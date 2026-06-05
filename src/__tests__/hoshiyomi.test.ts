import { describe, it, expect } from "vitest";
import { calculateFortune } from "../fortune/index.js";
import type { BirthInput } from "../fortune/types.js";

const sample: BirthInput = {
  birthDate: "1995-04-18",
  birthTime: "10:30",
  birthLongitude: 139.69, // 東京都
  gender: "male",
};

describe("calculateFortune (vendored 星読みAI logic)", () => {
  it("returns a fully populated CombinedFortuneData for a typical input", () => {
    const result = calculateFortune(sample, "yearly", new Date("2026-06-05"));

    expect(result.meishiki).toBeDefined();
    expect(result.meishiki.dayMaster).toMatch(/^[甲乙丙丁戊己庚辛壬癸]$/);
    expect(result.meishiki.dayPillar.tianGan).toBeDefined();
    expect(result.meishiki.dayPillar.diZhi).toBeDefined();

    expect(result.kyusei).toBeDefined();
    expect(result.kyusei.honmeisei).toMatch(/星$/);

    expect(result.shiWei).toBeDefined();
    expect(result.shiWei.mainStar).toBeDefined();
    expect(result.shiWei.bodyPalace).toMatch(/宮$/);

    expect(result.crossAnalysis).toBeDefined();
    expect(result.crossAnalysis.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.crossAnalysis.overallScore).toBeLessThanOrEqual(100);
  });

  it("handles unknown birth time gracefully", () => {
    const result = calculateFortune(
      { ...sample, birthTime: null, birthLongitude: null },
      "yearly",
    );

    expect(result.meishiki.hourPillar).toBeNull();
    // 紫微斗数は出生時刻不明なら概算フラグが立つ
    expect(result.shiWei.approximation).toBe("time-unknown");
  });
});
