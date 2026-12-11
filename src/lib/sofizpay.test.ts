import { describe, expect, it } from "vitest";
import { actualStatus, findProductGroup, groupProducts, inviteSchema, profitFor, rangesOverlap, rateFor, readRates, idoomOffer, internetSchema, isFinal, operatorForPhone, parseProductFamilies, parseProducts, postOutcome, productSlug, quickAmounts, MAX_CHECKS, needsPolling, POLL_INTERVAL, rechargeSchema, redact, toCsv, type Transaction } from "./sofizpay";

const order = { internalId: "3f0d8a3e-6a0b-4d0f-9a55-2f1f7e0c9b11", phone: "0661234567", operator: "mobilis", amount: 100, offer: "prepaid", confirmed: true };

describe("recharge request rules", () => {
  it("accepts a 10-digit Algerian mobile number with a supported operator", () => {
    expect(rechargeSchema.safeParse(order).success).toBe(true);
  });
  it("rejects wrong phone numbers", () => {
    for (const phone of ["661234567", "0461234567", "06612345678", "06612x4567"]) {
      expect(rechargeSchema.safeParse({ ...order, phone }).success).toBe(false);
    }
  });
  it("only allows mobilis, djezzy and ooredoo", () => {
    for (const operator of ["mobilis", "djezzy", "ooredoo"]) expect(rechargeSchema.safeParse({ ...order, operator }).success).toBe(true);
    expect(rechargeSchema.safeParse({ ...order, operator: "orange" }).success).toBe(false);
  });
  it("rejects zero or negative amounts and unconfirmed requests", () => {
    expect(rechargeSchema.safeParse({ ...order, amount: 0 }).success).toBe(false);
    expect(rechargeSchema.safeParse({ ...order, amount: -50 }).success).toBe(false);
    expect(rechargeSchema.safeParse({ ...order, confirmed: false }).success).toBe(false);
  });
});

describe("status verification rules", () => {
  it("never treats a missing or unknown provider status as success", () => {
    expect(actualStatus(undefined)).toBe("Unknown");
    expect(actualStatus("ok")).toBe("Unknown");
    expect(actualStatus("completed")).toBe("Completed");
  });
  it("stops only on Completed or Failed", () => {
    expect(isFinal("Completed")).toBe(true);
    expect(isFinal("Failed")).toBe(true);
    expect(isFinal("Pending")).toBe(false);
    expect(isFinal("Unknown")).toBe(false);
  });
  it("re-checks Pending and Processing every 5 to 10 seconds with a capped number of attempts", () => {
    expect(needsPolling("Pending")).toBe(true);
    expect(needsPolling("Processing")).toBe(true);
    expect(needsPolling("Unknown")).toBe(false);
    expect(POLL_INTERVAL).toBeGreaterThanOrEqual(5000);
    expect(POLL_INTERVAL).toBeLessThanOrEqual(10000);
    expect(MAX_CHECKS).toBe(20);
  });
});

describe("secret handling", () => {
  it("removes the key from logged values and keyed fields", () => {
    const logged = JSON.stringify(redact({ encrypted_sk: "SKEY123", url: "https://x/?encrypted_sk=SKEY123", note: "fine" }, "SKEY123"));
    expect(logged).not.toContain("SKEY123");
    expect(logged).toContain("fine");
  });
});

describe("CSV export", () => {
  it("neutralises spreadsheet formulas", () => {
    const csv = toCsv([{ status_message: "=HYPERLINK(1)", phone: "0661234567" } as Transaction]);
    expect(csv).toContain(`"'=HYPERLINK(1)"`);
  });
});

describe("reading the answer to a recharge request", () => {
  it("treats an explicit refusal such as insufficient balance as failed, not uncertain", () => {
    expect(postOutcome(400, { status: "error", message: "Insufficient balance. Your balance is 500.0 DZT." })).toBe("rejected");
  });
  it("keeps timeouts, server errors and non-JSON answers uncertain", () => {
    expect(postOutcome(null, {})).toBe("uncertain");
    expect(postOutcome(502, { status: "error" })).toBe("uncertain");
    expect(postOutcome(200, { message: "استجابة غير JSON من الخدمة" })).toBe("uncertain");
  });
  it("accepts only when an operation id comes back", () => {
    expect(postOutcome(200, { status: "success", operation_id: "abc" })).toBe("accepted");
  });
});

describe("recharge form shortcuts", () => {
  it("suggests the operator from the number prefix", () => {
    expect(operatorForPhone("0652282024")).toBe("mobilis");
    expect(operatorForPhone("0780292984")).toBe("djezzy");
    expect(operatorForPhone("0549591768")).toBe("ooredoo");
    expect(operatorForPhone("04")).toBeNull();
  });
  it("offers only shortcut amounts inside the saved limits", () => {
    expect(quickAmounts(100, 1000)).toEqual([100, 200, 500, 1000]);
    expect(quickAmounts(null, null)).toHaveLength(8);
  });
});

describe("SofizPay catalogue", () => {
  it("reads family names from the no-search response even when prices are absent", () => {
    expect(parseProductFamilies([{ name: "Bigo Live" }, { name: "PUBG" }, { name: "PUBG" }, { name: " " }, null])).toEqual(["Bigo Live", "PUBG"]);
    expect(parseProductFamilies("nope")).toEqual([]);
  });
  it("keeps only lines with a name and a numeric price", () => {
    expect(parseProducts([{ name: "PUBG 325 UC", price: "1185.81" }, { name: "", price: "1" }, { name: "x", price: "abc" }, null])).toEqual([{ name: "PUBG 325 UC", price: "1185.81" }]);
    expect(parseProducts("nope")).toEqual([]);
  });
  it("groups lines by family, cheapest first", () => {
    const groups = groupProducts([{ name: "Delta Force Pass Upgrade Level 30", price: "9138.27" }, { name: "Delta Force 320", price: "1142.76" }, { name: "PUBG 325 UC", price: "1185.81" }]);
    expect(groups.map(g => g.name)).toEqual(["Delta Force", "PUBG"]);
    expect(groups[0]?.items.map(i => i.price)).toEqual(["1142.76", "9138.27"]);
  });
  it("gives each product family a stable page and finds it by its slug", () => {
    const products = [{ name: "PUBG 325 UC", price: "1294.27", operator: "pubg", offer: "G2PUBG325" }];
    expect(productSlug("Bigo Live")).toBe("bigo-live");
    expect(findProductGroup(products, "pubg")?.name).toBe("PUBG");
    expect(findProductGroup(products, "free-fire")).toBeNull();
  });
});

describe("Idoom internet recharge rules", () => {
  const base = { internalId: "3f0d8a3e-6a0b-4d0f-9a55-2f1f7e0c9b11", confirmed: true };
  it("takes 10 digits for 4G and 9 digits for ADSL", () => {
    expect(internetSchema.safeParse({ ...base, service: "4g", phone: "0458230823", amount: 1000 }).success).toBe(true);
    expect(internetSchema.safeParse({ ...base, service: "adsl", phone: "045823082", amount: 1000 }).success).toBe(true);
    expect(internetSchema.safeParse({ ...base, service: "4g", phone: "045823082", amount: 1000 }).success).toBe(false);
    expect(internetSchema.safeParse({ ...base, service: "adsl", phone: "0458230823", amount: 1000 }).success).toBe(false);
  });
  it("accepts only the documented amounts", () => {
    for (const amount of [500, 1000, 2000, 3000, 5000, 10000]) expect(internetSchema.safeParse({ ...base, service: "4g", phone: "0458230823", amount }).success).toBe(true);
    for (const amount of [100, 1500, 20000]) expect(internetSchema.safeParse({ ...base, service: "4g", phone: "0458230823", amount }).success).toBe(false);
  });
  it("builds the offer text SofizPay documents", () => {
    expect(idoomOffer("4g", 1000)).toBe("IDOOM 4G 1000");
    expect(idoomOffer("adsl", 2000)).toBe("IDOOM ADSL 2000");
  });
});

describe("customer profit rates", () => {
  it("records 3% of a 1000 DA recharge as 30 DA profit, charging the full amount", () => {
    expect(profitFor(1000, 3)).toBe(30);
    expect(profitFor(150, 2.5)).toBe(3.75);
    expect(profitFor(500, 0)).toBe(0);
  });
  it("treats a missing or invalid rate as 0%", () => {
    expect(readRates({ mobilis: 3, djezzy: "2", ooredoo: -1, idoom: 500, games: 4 })).toEqual({ mobilis: 3, djezzy: 2, ooredoo: 0, idoom: 0, games: 4, bills: 0 });
    expect(readRates(null)).toEqual({ mobilis: 0, djezzy: 0, ooredoo: 0, idoom: 0, games: 0, bills: 0 });
  });
  it("needs a valid email and rates between 0 and 100 to invite", () => {
    const rates = { mobilis: 3, djezzy: 3, ooredoo: 3, idoom: 2 };
    expect(inviteSchema.parse({ email: " Ali@Example.com ", name: "علي", rates, balance: 0 }).email).toBe("ali@example.com");
    expect(inviteSchema.safeParse({ email: "nope", name: "", rates, balance: 0 }).success).toBe(false);
    expect(inviteSchema.safeParse({ email: "a@b.dz", name: "", rates: { ...rates, idoom: 101 }, balance: 0 }).success).toBe(false);
  });
});

describe("rates that depend on the amount", () => {
  const rules = [
    { product: "mobilis", min_amount: 0, max_amount: 1000, percentage: 2 },
    { product: "mobilis", min_amount: 1000, max_amount: null, percentage: 4 },
  ];
  it("uses the range that contains the amount, with the upper limit excluded", () => {
    expect(rateFor(500, "mobilis", rules, 3)).toBe(2);
    expect(rateFor(1000, "mobilis", rules, 3)).toBe(4);
    expect(rateFor(5000, "mobilis", rules, 3)).toBe(4);
  });
  it("falls back to the customer's flat rate when no range of that product matches", () => {
    expect(rateFor(500, "djezzy", rules, 3)).toBe(3);
    expect(rateFor(50, "mobilis", [{ product: "mobilis", min_amount: 100, max_amount: 200, percentage: 9 }], 1)).toBe(1);
  });
  it("refuses two ranges that share an amount", () => {
    expect(rangesOverlap({ min_amount: 0, max_amount: 1000 }, { min_amount: 1000, max_amount: null })).toBe(false);
    expect(rangesOverlap({ min_amount: 0, max_amount: 1000 }, { min_amount: 500, max_amount: 2000 })).toBe(true);
    expect(rangesOverlap({ min_amount: 0, max_amount: null }, { min_amount: 5000, max_amount: null })).toBe(true);
  });
});

import { phoneOffersFrom, streamResult } from "./sofizpay";
describe("phone offers stream", () => {
  it("takes the offers from the final event", () => {
    const text = 'data: {"type":"connection"}\n\ndata: {"type":"final","status":"success","data":{"status":"success","offers_prices":[{"name":"Dima 1000","amount":"1000.00"},{"name":"Offres Internet","amount":null}]}}\n';
    expect(phoneOffersFrom(streamResult(text))).toEqual([{ name: "Dima 1000", amount: 1000 }]);
  });
  it("reports an error event as an error", () => {
    expect(streamResult('data: {"type":"error","message":"busy"}\n')).toEqual({ status: "error", message: "busy" });
  });
  it("reads a plain JSON refusal", () => {
    expect(streamResult('{"status":"error","message":"Missing required parameter: phone"}')).toEqual({ status: "error", message: "Missing required parameter: phone" });
  });
});
