export const prosperityBenefits = [
  {
    threshold: 10,
    title: "商貿興盛",
    description: "當你或你的盟友需要支付任何理由的金錢消耗時，金額減半。"
  },
  {
    threshold: 15,
    title: "熱情款待",
    description: "當地人樂於接待你與盟友：在該地區內，你們總是可以免費休息，無需支付金錢。此外，在此地區進行的旅行檢定不會使用大於 d8 的骰。"
  },
  {
    threshold: 20,
    title: "反派壓制",
    description: "當該地區內的反派使用終極點時，必須消耗兩倍數量的終極點。"
  }
] as const;

export function getProsperityScore(status: string): number | undefined {
  const score = /^繁榮度\((\d+)\)$/.exec(status)?.[1];
  if (score === undefined) return undefined;
  const value = Number(score);
  return Number.isSafeInteger(value) ? value : undefined;
}

export function getProsperityTier(score: number): 0 | 10 | 15 | 20 {
  if (score >= 20) return 20;
  if (score >= 15) return 15;
  if (score >= 10) return 10;
  return 0;
}
