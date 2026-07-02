import { describe, expect, test } from "bun:test";
import {
  deadlineConfirmationForSource,
  parseClientCreate,
  parseClientList,
  parseCourtFileAdd,
  parseCourtFileList,
  parseDeadlineAdd,
  parseDeadlineList,
  parseHearingAdd,
  parseHearingList,
  parseMatterCreate,
  parseMatterList,
  parsePartyAdd,
  parsePartyList,
  parseTaskCreate,
  parseTaskList,
} from "./crud";

describe("dava-core CRUD input parsing", () => {
  test("parses client.create and trims optional fields", () => {
    expect(
      parseClientCreate({
        kind: "person",
        displayName: "  Ayse Kaya  ",
        email: " ayse@example.test ",
        phone: "",
      }),
    ).toEqual({
      kind: "person",
      displayName: "Ayse Kaya",
      email: "ayse@example.test",
      phone: undefined,
      address: undefined,
      notes: undefined,
      vkn: undefined,
    });
  });

  test("rejects invalid client kind", () => {
    expect(() => parseClientCreate({ kind: "company", displayName: "Kaya" })).toThrow();
  });

  test("parses matter.create", () => {
    expect(
      parseMatterCreate({
        clientId: "client-1",
        title: " Alacak davası ",
        kind: "litigation",
        openedOn: "2026-07-02",
      }),
    ).toEqual({
      clientId: "client-1",
      title: "Alacak davası",
      kind: "litigation",
      openedOn: "2026-07-02",
      ownerUserId: undefined,
      referenceCode: undefined,
    });
  });

  test("clamps list limits and validates filters", () => {
    expect(parseClientList({ limit: "250" }).limit).toBe(100);
    expect(parseMatterList({ limit: "2", status: "open", kind: "litigation" })).toEqual({
      limit: 2,
      status: "open",
      kind: "litigation",
      cursor: undefined,
      ownerUserId: undefined,
      q: undefined,
    });
    expect(() => parseMatterList({ status: "missing" })).toThrow();
  });

  test("parses party.add and party.list", () => {
    expect(
      parsePartyAdd({
        matterId: "matter-1",
        role: " davaci ",
        displayName: " Ali Veli ",
        isClient: "true",
        clientId: " client-1 ",
        contact: " ali@example.test ",
      }),
    ).toEqual({
      matterId: "matter-1",
      role: "davaci",
      displayName: "Ali Veli",
      isClient: true,
      clientId: "client-1",
      contact: "ali@example.test",
      vkn: undefined,
    });

    expect(parsePartyList({ limit: "4", role: "davali", q: "veli" })).toEqual({
      limit: 4,
      cursor: undefined,
      q: "veli",
      matterId: undefined,
      role: "davali",
      clientId: undefined,
    });
    expect(() => parsePartyAdd({ matterId: "matter-1", role: "davaci", isClient: true })).toThrow();
    expect(() => parsePartyList({ role: "wrong" })).toThrow();
  });

  test("parses courtFile.add and courtFile.list", () => {
    expect(
      parseCourtFileAdd({
        matterId: "matter-1",
        esasNo: " 2026/12 ",
        courtName: " Istanbul 1. Asliye Hukuk ",
        branch: "hukuk",
        openedOn: "2026-07-02",
      }),
    ).toEqual({
      matterId: "matter-1",
      esasNo: "2026/12",
      kararNo: undefined,
      courtName: "Istanbul 1. Asliye Hukuk",
      courtUnit: undefined,
      branch: "hukuk",
      uyapFileRef: undefined,
      openedOn: "2026-07-02",
      status: undefined,
    });

    expect(parseCourtFileList({ branch: "icra", q: "icra" })).toEqual({
      limit: 25,
      cursor: undefined,
      q: "icra",
      matterId: undefined,
      branch: "icra",
    });
    expect(() => parseCourtFileAdd({ matterId: "matter-1", branch: "wrong" })).toThrow();
  });

  test("parses hearing.add and hearing.list", () => {
    expect(
      parseHearingAdd({
        matterId: "matter-1",
        courtFileId: " court-1 ",
        scheduledAt: "2026-07-02T09:30:00.000Z",
        location: " Istanbul 12. Asliye ",
      }),
    ).toEqual({
      matterId: "matter-1",
      courtFileId: "court-1",
      scheduledAt: "2026-07-02T09:30:00.000Z",
      location: "Istanbul 12. Asliye",
      kind: undefined,
    });

    expect(parseHearingList({ limit: "5", fromAt: "2026-07-01" })).toEqual({
      limit: 5,
      cursor: undefined,
      matterId: undefined,
      fromAt: "2026-07-01",
      toAt: undefined,
    });
    expect(() => parseHearingAdd({ matterId: "matter-1", scheduledAt: "soon" })).toThrow();
  });

  test("parses deadline.add and enforces confirmation source invariant", () => {
    expect(
      parseDeadlineAdd({
        matterId: "matter-1",
        label: " Cevap dilekçesi ",
        dueAt: "2026-07-10T17:00:00.000Z",
        source: "uyap",
      }),
    ).toEqual({
      matterId: "matter-1",
      label: "Cevap dilekçesi",
      dueAt: "2026-07-10T17:00:00.000Z",
      basis: undefined,
      source: "uyap",
    });

    expect(deadlineConfirmationForSource("manual")).toBe("confirmed");
    expect(deadlineConfirmationForSource("uyap")).toBe("needs_review");
    expect(deadlineConfirmationForSource("uets")).toBe("needs_review");
    expect(deadlineConfirmationForSource("ai_suggested")).toBe("needs_review");
    expect(() => parseDeadlineAdd({ matterId: "matter-1", label: "x", dueAt: "bad" })).toThrow();
  });

  test("parses deadline.list filters", () => {
    expect(
      parseDeadlineList({
        limit: "3",
        matterId: "matter-1",
        q: "dilekçe",
        onlyOpen: "true",
        confirmation: "needs_review",
      }),
    ).toEqual({
      limit: 3,
      cursor: undefined,
      q: "dilekçe",
      matterId: "matter-1",
      dueBefore: undefined,
      onlyOpen: true,
      confirmation: "needs_review",
    });
    expect(() => parseDeadlineList({ confirmation: "unknown" })).toThrow();
  });

  test("parses task.create and task.list", () => {
    expect(
      parseTaskCreate({
        matterId: "matter-1",
        title: " Evrak kontrol ",
        assigneeUserId: " user-1 ",
        dueAt: "2026-07-09T12:00:00.000Z",
        priority: "2",
      }),
    ).toEqual({
      matterId: "matter-1",
      title: "Evrak kontrol",
      assigneeUserId: "user-1",
      dueAt: "2026-07-09T12:00:00.000Z",
      priority: 2,
    });

    expect(parseTaskList({ status: "todo", assigneeUserId: "user-1" })).toEqual({
      limit: 25,
      cursor: undefined,
      q: undefined,
      assigneeUserId: "user-1",
      status: "todo",
      matterId: undefined,
    });
    expect(() => parseTaskCreate({ title: "x", priority: "20" })).toThrow();
    expect(() => parseTaskList({ status: "missing" })).toThrow();
  });
});
