import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { customerCatalog, customerData } from "./customers.functions";
import { customerRejection } from "./customer-messages";

async function customerRead<T>(read: () => Promise<T>): Promise<T> {
  try { return await read(); }
  catch (cause) { throw new Error(customerRejection(cause)); }
}

/** The signed-in customer's own account; null when the admin has not added this email. */
export function useCustomerData(enabled = true) {
  const fn = useServerFn(customerData);
  return useQuery({ queryKey: ["customer"], queryFn: () => customerRead(() => fn()), enabled });
}

/** Live digital products & games catalog available to an active customer. */
export function useCustomerCatalog(enabled = true) {
  const fn = useServerFn(customerCatalog);
  return useQuery({ queryKey: ["customer", "catalog"], queryFn: () => customerRead(() => fn()), enabled, staleTime: 5 * 60_000 });
}
