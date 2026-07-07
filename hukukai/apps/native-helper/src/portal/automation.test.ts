import { describe, expect, test } from "bun:test";
import { ManualPortalAutomation, StubPortalAutomation } from "./automation";

describe("portal automation adapter", () => {
  test("stub queryFile returns reference data marked as stub", async () => {
    const automation = new StubPortalAutomation();
    const result = await automation.queryFile({ esasNo: "2026/42" });

    expect(result.ok).toBe(true);
    expect(result.data?.esasNo).toBe("2026/42");
    expect(result.data?.source).toBe("stub");
  });

  test("stub confirmSend requires confirmation proof", async () => {
    const automation = new StubPortalAutomation();
    const result = await automation.confirmSend({});

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("CONFIRMATION_REQUIRED");
  });

  test("manual mode opens UYAP portal but refuses scraping commands", async () => {
    const opened: string[] = [];
    const automation = new ManualPortalAutomation(async (url) => {
      opened.push(url);
    });

    const session = await automation.openSession();
    const query = await automation.queryFile();

    expect(session.ok).toBe(true);
    expect(opened).toEqual(["https://avukat.uyap.gov.tr/"]);
    expect(query.ok).toBe(false);
    expect(query.errorCode).toBe("PORTAL_AUTOMATION_DISABLED");
  });
});
