import { CapabilityHandlersDispatcher } from "./capability-handlers";

describe("CapabilityHandlersDispatcher fail-closed boundary", () => {
  const dispatcher = new CapabilityHandlersDispatcher();

  it("does not create a generic Supabase client from a caller token", () => {
    expect(dispatcher.createUserScopedClient("caller-supplied-token")).toBeNull();
  });

  it("does not claim synthetic fixtures prove cross-tenant RLS", () => {
    expect(dispatcher.verifyCrossTenantIsolation("tenant-a", "tenant-b")).toBe(false);
  });

  it("blocks capability execution until trusted task and customer-connection authority exists", async () => {
    await expect(
      dispatcher.executeCapability({
        capabilityKey: "procurement.supplier_delay_analysis",
        tenantId: "tenant-a",
        userRole: "admin",
        bindingId: "binding-1",
        serviceName: "procurement",
      })
    ).rejects.toThrow("ZOON_CAPABILITY_AUTHORITY_REQUIRED");
  });
});
