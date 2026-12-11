import { describe, expect, it } from "vitest";
import { billFetchSchema, billPaySchema, digitalOrderSchema, enabledInList, matchingDigitalProduct, selectBillForPayment, type Bill } from "./integration";
import { encryptBillSecret, serviceEnabled } from "./sofizpay.server";

const digital = {
  internalId: "3f0d8a3e-6a0b-4d0f-9a55-2f1f7e0c9b11",
  playerId: "5123456789",
  name: "PUBG 325 UC",
  operator: "pubg",
  offer: "G2PUBG325",
  amount: 1294.27,
  confirmed: true as const,
};

describe("digital product purchase rules", () => {
  it("requires a beneficiary id and explicit confirmation", () => {
    expect(digitalOrderSchema.safeParse(digital).success).toBe(true);
    expect(digitalOrderSchema.safeParse({ ...digital, playerId: " " }).success).toBe(false);
    expect(digitalOrderSchema.safeParse({ ...digital, confirmed: false }).success).toBe(false);
  });
  it("accepts only the exact live product, offer and price", () => {
    const products = [{ name: digital.name, price: "1294.27", operator: "pubg", offer: "G2PUBG325" }];
    expect(matchingDigitalProduct(products, digital)?.price).toBe("1294.27");
    expect(matchingDigitalProduct(products, { ...digital, amount: 1 })).toBeUndefined();
    expect(matchingDigitalProduct(products, { ...digital, offer: "ALTERED" })).toBeUndefined();
  });
});

describe("live bill payment rules", () => {
  const bill: Bill = { billNumber: "000000000000", amount: 1500, ebb: "000", customerNumber: "00000000000", label: "1500 DZD" };
  it("requires a supported provider and a reference before fetching", () => {
    expect(billFetchSchema.safeParse({ service: "sonelgaz", reference: "00000000000" }).success).toBe(true);
    expect(billFetchSchema.safeParse({ service: "unknown", reference: "00000000000" }).success).toBe(false);
    expect(billFetchSchema.safeParse({ service: "sonelgaz", reference: "1" }).success).toBe(false);
  });
  it("pays only one selected bill at its unchanged live amount", () => {
    expect(selectBillForPayment([bill], bill.billNumber, 1500)).toEqual(bill);
    expect(selectBillForPayment([bill], bill.billNumber, 1)).toBeUndefined();
    expect(selectBillForPayment([bill, { ...bill, billNumber: "2" }], undefined, 1500)).toBeUndefined();
  });
  it("requires explicit confirmation for the payment", () => {
    expect(billPaySchema.safeParse({ service: "sonelgaz", reference: "00000000000", billNumber: bill.billNumber, internalId: digital.internalId, amount: 1500, confirmed: true }).success).toBe(true);
    expect(billPaySchema.safeParse({ service: "sonelgaz", reference: "00000000000", billNumber: bill.billNumber, internalId: digital.internalId, amount: 1500, confirmed: false }).success).toBe(false);
  });
});

describe("service availability and bill-key protection", () => {
  it("fails closed when a service is not in the enabled list", () => {
    expect(enabledInList(["games"], "games")).toBe(true);
    expect(enabledInList([], "games")).toBe(false);
    expect(serviceEnabled({ enabled_services: ["bills"] } as never, "games")).toBe(false);
    expect(serviceEnabled({ enabled_services: ["games"] } as never, "games")).toBe(true);
  });
  it("uses RSA-OAEP for a pure secret and preserves an already encrypted key", async () => {
    const pure = `S${"x".repeat(55)}`;
    const encrypted = await encryptBillSecret(pure);
    expect(encrypted).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    expect(encrypted).toHaveLength(344);
    expect(await encryptBillSecret("already-encrypted")).toBe("already-encrypted");
  });
});
