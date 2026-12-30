import { afterEach, beforeEach, describe, expect, jest, test } from "bun:test";
import { createRefresh } from "../public/js/refresh.js";

const OLD = "203.0.113.42";
const NEW = "198.51.100.7";

function setup() {
  const page = { hidden: false, failed: false, shown: "" };
  const lookups = [];
  const { check, refresh } = createRefresh({
    lookup: () => {
      const pending = Promise.withResolvers();
      lookups.push(pending);
      return pending.promise;
    },
    onAddress(ip) {
      page.shown = ip;
      page.failed = false;
    },
    onFailure() {
      if (!page.shown) page.failed = true;
    },
    isHidden: () => page.hidden,
    hasFailed: () => page.failed,
  });

  const settle = async (i, ip) => {
    if (ip) lookups[i].resolve(ip);
    else lookups[i].reject(new Error("no route"));
    await lookups[i].promise.catch(() => {});
    await Promise.resolve();
  };

  return { page, lookups, check, refresh, settle };
}

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe("refresh", () => {
  test("a burst at 3 s gives exactly one check at 10 s", async () => {
    const { lookups, check, refresh, settle } = setup();
    check();
    await settle(0, OLD);

    jest.advanceTimersByTime(3_000);
    refresh();
    refresh();
    jest.advanceTimersByTime(6_999);
    expect(lookups).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(lookups).toHaveLength(2);

    await settle(1, NEW);
    jest.advanceTimersByTime(60_000);
    expect(lookups).toHaveLength(2);
  });

  test("an event more than 10 s after the last check looks up at once", async () => {
    const { lookups, check, refresh, settle } = setup();
    check();
    await settle(0, OLD);

    jest.advanceTimersByTime(10_000);
    refresh();
    expect(lookups).toHaveLength(2);
  });

  test("a failed recheck followed by online recovers", async () => {
    const { page, lookups, check, refresh, settle } = setup();
    check();
    await settle(0, OLD);

    jest.advanceTimersByTime(20_000);
    refresh();
    await settle(1, null);
    expect(page).toMatchObject({ shown: OLD, failed: false });

    jest.advanceTimersByTime(1_000);
    refresh();
    jest.advanceTimersByTime(9_000);
    expect(lookups).toHaveLength(3);
    await settle(2, NEW);
    expect(page.shown).toBe(NEW);
  });

  test("an event during a check is not lost", async () => {
    const { page, lookups, check, refresh, settle } = setup();
    check();
    jest.advanceTimersByTime(3_000);
    refresh();
    await settle(0, OLD);

    jest.advanceTimersByTime(7_000);
    expect(lookups).toHaveLength(2);
    await settle(1, NEW);
    expect(page.shown).toBe(NEW);
  });

  test("never looks up while hidden", async () => {
    const { page, lookups, check, refresh, settle } = setup();
    check();
    await settle(0, OLD);

    jest.advanceTimersByTime(3_000);
    refresh();
    page.hidden = true;
    jest.advanceTimersByTime(60_000);
    refresh();
    expect(lookups).toHaveLength(1);

    page.hidden = false;
    refresh();
    expect(lookups).toHaveLength(2);
  });

  test("a failed first load retries at once", async () => {
    const { page, lookups, check, refresh, settle } = setup();
    check();
    await settle(0, null);
    expect(page.failed).toBe(true);

    refresh();
    expect(lookups).toHaveLength(2);
    await settle(1, OLD);
    expect(page).toMatchObject({ shown: OLD, failed: false });
  });

  test("an older result never overwrites a newer one", async () => {
    const { page, check, refresh, settle } = setup();
    check();
    jest.advanceTimersByTime(10_000);
    refresh();
    await settle(1, NEW);
    await settle(0, OLD);
    expect(page.shown).toBe(NEW);
  });

  test("an older failure is ignored too", async () => {
    const { page, check, refresh, settle } = setup();
    check();
    jest.advanceTimersByTime(10_000);
    refresh();
    await settle(0, null);
    expect(page.failed).toBe(false);
  });

  test("no events means no lookups", async () => {
    const { lookups, check, settle } = setup();
    check();
    await settle(0, OLD);
    jest.advanceTimersByTime(3_600_000);
    expect(lookups).toHaveLength(1);
  });
});
