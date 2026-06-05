/**
 * 星読みAI tools
 *
 * Wraps the vendored fortune calculation logic (`src/fortune/`)
 * and exposes it as MCP tools.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { calculateFortune } from "../fortune/index.js";
import { PREFECTURE_LONGITUDES } from "../fortune/solar-time.js";
import type { BirthInput, PeriodType } from "../fortune/types.js";

/** Birth input schema shared by all hoshiyomi tools */
const birthInputSchema = z.object({
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD")
    .describe("Birth date in YYYY-MM-DD"),
  birthTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "HH:mm")
    .nullable()
    .optional()
    .describe("Birth time in HH:mm. Null/omitted if unknown."),
  gender: z
    .enum(["male", "female"])
    .describe("Gender (affects 大運 direction)"),
  birthLongitude: z
    .number()
    .min(122)
    .max(154)
    .nullable()
    .optional()
    .describe("Birth longitude (degrees). Used for true solar time correction."),
  birthPrefecture: z
    .string()
    .optional()
    .describe(
      "Japanese prefecture name (e.g. 東京都, 大阪府). Resolved to longitude if birthLongitude is not provided.",
    ),
});

type BirthInputArgs = z.infer<typeof birthInputSchema>;

function resolveBirthInput(args: BirthInputArgs): BirthInput {
  let longitude = args.birthLongitude ?? null;
  if (longitude === null && args.birthPrefecture) {
    longitude = PREFECTURE_LONGITUDES[args.birthPrefecture] ?? null;
  }
  return {
    birthDate: args.birthDate,
    birthTime: args.birthTime ?? null,
    birthLongitude: longitude,
    gender: args.gender,
  };
}

export function registerHoshiyomiTools(server: McpServer): void {
  // -----------------------------------------------------------
  // Tool 1: full structured reading
  // -----------------------------------------------------------
  server.registerTool(
    "hoshiyomi_full_reading",
    {
      title: "星読みAI: full structured reading",
      description:
        "東洋占術 3 種（四柱推命 / 九星気学 / 紫微斗数）+ クロス分析の構造化結果を返す。生年月日と性別が必須、出生時刻と出生地（経度 or 都道府県）は任意。",
      inputSchema: birthInputSchema.extend({
        periodType: z
          .enum(["daily", "monthly", "yearly", "decadal"])
          .default("yearly")
          .describe("解析する期間スコープ"),
        targetDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("基準日（YYYY-MM-DD）。未指定なら今日"),
      }).shape,
    },
    async (args) => {
      const input = resolveBirthInput(args);
      const periodType = (args.periodType ?? "yearly") as PeriodType;
      const targetDate = args.targetDate
        ? new Date(args.targetDate)
        : new Date();
      const result = calculateFortune(input, periodType, targetDate);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    },
  );

  // -----------------------------------------------------------
  // Tool 2: human-readable summary
  // -----------------------------------------------------------
  server.registerTool(
    "hoshiyomi_summary",
    {
      title: "星読みAI: human-readable summary",
      description:
        "占術結果のうち、人間が読みやすい要点だけを Markdown でまとめて返す。Claude が会話で軽く触れたいときに使う。",
      inputSchema: birthInputSchema.shape,
    },
    async (args) => {
      const input = resolveBirthInput(args);
      const result = calculateFortune(input, "yearly", new Date());

      const md = renderSummaryMarkdown(result);
      return {
        content: [{ type: "text", text: md }],
      };
    },
  );

  // -----------------------------------------------------------
  // Tool 3: list supported prefectures
  // -----------------------------------------------------------
  server.registerTool(
    "hoshiyomi_list_prefectures",
    {
      title: "星読みAI: list supported prefectures",
      description:
        "真太陽時補正に対応している都道府県の一覧。birthPrefecture に渡せる値の確認用。",
      inputSchema: z.object({}).shape,
    },
    async () => ({
      content: [
        {
          type: "text",
          text: Object.keys(PREFECTURE_LONGITUDES).join(", "),
        },
      ],
    }),
  );
}

/** Render a compact Markdown summary from a full reading result. */
function renderSummaryMarkdown(
  result: ReturnType<typeof calculateFortune>,
): string {
  const { meishiki, kyusei, shiWei, crossAnalysis } = result;
  const lines: string[] = [];

  lines.push("# 星読み — 要点サマリー");
  lines.push("");
  lines.push("## 四柱推命");
  lines.push(
    `- 日柱: ${meishiki.dayPillar.tianGan}${meishiki.dayPillar.diZhi}（日干: ${meishiki.dayMaster}）`,
  );
  lines.push(`- 強弱: ${meishiki.strength}`);
  lines.push(`- 五行バランス: ${formatWuxing(meishiki.wuXingBalance)}`);
  lines.push("");
  lines.push("## 九星気学");
  lines.push(
    `- 本命星: ${kyusei.honmeisei}（${kyusei.honmeiseiNumber}）`,
  );
  lines.push(`- 月命星: ${kyusei.getsumeisei}`);
  lines.push("");
  lines.push("## 紫微斗数");
  lines.push(`- 命宮主星: ${shiWei.mainStar}`);
  lines.push(`- 身宮: ${shiWei.bodyPalace}`);
  lines.push(`- 五行局: ${shiWei.fiveElementsClass}`);
  if (shiWei.approximation === "time-unknown") {
    lines.push("- ※ 出生時刻不明のため概算");
  }
  lines.push("");
  lines.push("## クロス分析");
  lines.push(`- 総合スコア: ${crossAnalysis.overallScore}/100`);
  lines.push(`- 信頼度: ${crossAnalysis.overallConfidence}/100`);
  lines.push(`- 最も一致した領域: ${crossAnalysis.strongestDomain}`);
  lines.push(`- 最も分かれた領域: ${crossAnalysis.weakestDomain}`);
  lines.push("");
  lines.push(
    "> 注意: 占術結果は診断や予言ではありません。重大な意思決定にはご自身の判断と専門家への相談を優先してください。",
  );
  return lines.join("\n");
}

function formatWuxing(balance: {
  木: number;
  火: number;
  土: number;
  金: number;
  水: number;
}): string {
  return (["木", "火", "土", "金", "水"] as const)
    .map((k) => `${k}:${balance[k]}`)
    .join(" / ");
}
