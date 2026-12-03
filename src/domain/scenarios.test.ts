import { describe, expect, it } from "vitest";
import { evaluate } from "./evaluate";
import { buildPause, buildRestore, pauseAvailability, restoreAvailability } from "./actions";
import { d, deepFreeze, entries, habits, makeLog, pause, restore, run, start, START } from "./test-support";
import type { Habit, Pause } from "./types";

/**
 * Each describe block is one rule from the spec (section numbers in the titles).
 * Day i = START + i (2026-01-01 is a Thursday). `counts[i]` = habits ticked on day i; 4 habits unless stated.
 */

describe("3.2 daily completion", () => {
  it("4 habits: ticking 2 meets the requirement, ticking 1 does not", () => {
    const ok = evaluate(makeLog({ counts: [2] }), d(0));
    expect(ok.todayRecord).toMatchObject({ status: "success", completed: 2, total: 4, required: 2 });
    expect(ok.streak.current).toBe(1);

    const no = evaluate(makeLog({ counts: [1] }), d(0));
    expect(no.todayRecord).toMatchObject({ status: "open", completed: 1, required: 2 });
    expect(no.streak.current).toBe(0);
    expect(no.remainingToday).toBe(1);
  });

  it.each([
    [6, 3],
    [8, 4],
    [5, 3], // odd count rounds UP (Q3)
    [3, 2],
  ])("%i habits need %i: one fewer is not enough, exactly enough succeeds", (n, need) => {
    const short = evaluate(makeLog({ habitCount: n, counts: [need - 1] }), d(0));
    const enough = evaluate(makeLog({ habitCount: n, counts: [need] }), d(0));
    expect(short.todayRecord?.status).toBe("open");
    expect(enough.todayRecord?.status).toBe("success");
  });

  it("a habit added later changes the requirement only from that day on (snapshot rule, Q3)", () => {
    // 4 habits through day 9; a 5th habit counts from day 10, so 2 ticks stop being enough.
    const hs: Habit[] = [...habits(4), { id: "reading", createdOn: d(10) }];
    const counts = [...run(10, 2), 2]; // day 9 = 2 ticks (fine), day 10 = 2 ticks (needs 3 now)
    const ev = evaluate(makeLog({ habits: hs, counts }), d(11));
    expect(ev.days[9]).toMatchObject({ status: "success", total: 4, required: 2 });
    expect(ev.days[10]).toMatchObject({ total: 5, required: 3 });
    expect(ev.days[10].status).not.toBe("success");
  });

  it("an archived habit stops counting from archivedOn and its old ticks stay valid before that", () => {
    const hs: Habit[] = habits(4).map((h) => (h.id === "news" ? { ...h, archivedOn: d(5) } : h));
    const e = entries([...run(10, 2)], ["news", "cyber"]); // ticks the archived habit + one more
    const ev = evaluate(makeLog({ habits: hs, entries: e }), d(9));
    expect(ev.days[4]).toMatchObject({ total: 4, completed: 2, status: "success" });
    expect(ev.days[5]).toMatchObject({ total: 3, completed: 1 }); // 'news' tick no longer counts
    expect(ev.days[5].status).not.toBe("success");
    expect(ev.diagnostics.ignoredHabitIds).toBeGreaterThan(0);
  });

  it("un-ticking today recomputes the streak (Q4); the day before is untouched", () => {
    const ticked = evaluate(makeLog({ counts: [...run(5), 2] }), d(5));
    const unticked = evaluate(makeLog({ counts: [...run(5), 1] }), d(5));
    expect(ticked.streak.current).toBe(6);
    expect(unticked.streak.current).toBe(5);
    expect(unticked.todayRecord?.status).toBe("open");
  });
});

describe("3.3 streak", () => {
  it("consecutive successful days: 4 days -> streak 4 (spec example)", () => {
    expect(evaluate(makeLog({ counts: run(4) }), d(3)).streak.current).toBe(4);
  });

  it("an unfinished TODAY never breaks the streak", () => {
    const ev = evaluate(makeLog({ counts: [...run(3), 0] }), d(3));
    expect(ev.streak.current).toBe(3);
    expect(ev.todayRecord?.status).toBe("open");
  });

  it("48-day streak, a missed day, nothing since -> 0 (spec example)", () => {
    const ev = evaluate(makeLog({ counts: [...run(48), 0, 0] }), d(50));
    expect(ev.streak.current).toBe(0);
    expect(ev.streak.best).toBe(48);
    expect(ev.breaks).toEqual([{ date: d(48), streakLost: 48 }]);
  });

  it("the day after the miss, the streak is HELD at 48 (restore window), not already 0", () => {
    const ev = evaluate(makeLog({ counts: [...run(48), 0] }), d(49));
    expect(ev.days[48].status).toBe("at-risk");
    expect(ev.streak.current).toBe(48);
    expect(ev.breaks).toEqual([]);
  });

  it("best streak is kept forever: 120 -> reset -> best still 120 (spec example)", () => {
    const ev = evaluate(makeLog({ counts: [...run(120), 0, 0, 0] }), d(123));
    expect(ev.streak.current).toBe(0);
    expect(ev.streak.best).toBe(120);
  });

  it("a restart after a break counts from 1 and never lowers best", () => {
    const ev = evaluate(makeLog({ counts: [...run(30), 0, 0, ...run(5)] }), d(36));
    expect(ev.streak.current).toBe(5);
    expect(ev.streak.best).toBe(30);
  });

  it("a long absence counts every skipped day as missed", () => {
    const ev = evaluate(makeLog({ counts: [...run(10)] }), d(40));
    expect(ev.streak.current).toBe(0);
    expect(ev.streak.best).toBe(10);
    expect(ev.days.filter((x) => x.status === "missed")).toHaveLength(30);
  });

  it("a user who never ticks anything has no streak and no 'break' to report", () => {
    const ev = evaluate(makeLog({ counts: [] }), d(30));
    expect(ev.streak).toMatchObject({ current: 0, best: 0 });
    expect(ev.breaks).toEqual([]);
  });

  it("before the start date nothing exists yet", () => {
    const ev = evaluate(makeLog({ counts: run(3) }), "2025-12-31");
    expect(ev.started).toBe(false);
    expect(ev.days).toEqual([]);
    expect(ev.todayRecord).toBeNull();
    expect(ev.streak).toMatchObject({ current: 0, best: 0 });
    expect(ev.challenge.status).toBe("not-started");
    expect(ev.diagnostics.futureEntries).toBe(3);
  });

  it("days before the start date are never 'missed'", () => {
    const ev = evaluate(makeLog({ counts: [2, 2], startDate: d(0) }), d(1));
    expect(ev.days.map((x) => x.date)).toEqual([d(0), d(1)]);
  });
});

describe("3.4 challenges (decision Q2: cumulative, tiers of one streak)", () => {
  it("progress rises only on successful days: 3 days -> 3/100 (spec example)", () => {
    const ev = evaluate(makeLog({ counts: run(3), challengeStarts: [start(100)] }), d(2));
    expect(ev.challenge).toMatchObject({ status: "active", activeTier: 100, progress: 3, length: 100, percent: 3 });
  });

  it("a day below the requirement adds nothing", () => {
    const ev = evaluate(makeLog({ counts: [2, 2, 1], challengeStarts: [start(100)] }), d(2));
    expect(ev.challenge.progress).toBe(2);
  });

  it("completing 100 days offers the 200 challenge (spec example)", () => {
    const ev = evaluate(makeLog({ counts: run(100), challengeStarts: [start(100)] }), d(99));
    expect(ev.challenge).toMatchObject({
      status: "awaiting-start",
      activeTier: null,
      offeredTier: 200,
      progress: null,
      completed: [{ tier: 100, completedOn: d(99) }],
    });
    expect(ev.streak.current).toBe(100);
  });

  it("99 days is not complete yet", () => {
    const ev = evaluate(makeLog({ counts: run(99), challengeStarts: [start(100)] }), d(98));
    expect(ev.challenge).toMatchObject({ status: "active", progress: 99, percent: 99, completed: [] });
  });

  it("YOUR RULE: finish 100, start 200, next successful day reads 101 / 200 (never 0)", () => {
    const starts = [start(100), start(200, 99)]; // "Start Now" tapped the day 100 completes
    const ev = evaluate(makeLog({ counts: run(101), challengeStarts: starts }), d(100));
    expect(ev.streak.current).toBe(101);
    expect(ev.challenge).toMatchObject({ status: "active", activeTier: 200, progress: 101, length: 200, percent: 50 });
    expect(ev.challenge.completed).toEqual([{ tier: 100, completedOn: d(99) }]);
  });

  it("YOUR RULE: if the streak breaks, it resets to 0 / 200 on the SAME tier", () => {
    const starts = [start(100), start(200, 99)];
    const ev = evaluate(makeLog({ counts: [...run(150), 0, 0], challengeStarts: starts }), d(152));
    expect(ev.streak.current).toBe(0);
    expect(ev.streak.best).toBe(150);
    expect(ev.challenge).toMatchObject({ status: "active", activeTier: 200, progress: 0, length: 200, percent: 0 });
    expect(ev.challenge.completed).toEqual([{ tier: 100, completedOn: d(99) }]); // history is kept
  });

  it("breaking while on the first tier restarts it at 0 / 100", () => {
    const ev = evaluate(makeLog({ counts: [...run(40), 0, 0], challengeStarts: [start(100)] }), d(42));
    expect(ev.challenge).toMatchObject({ activeTier: 100, progress: 0 });
  });

  it("'Later': the streak keeps counting, and starting later credits what was built (Q12)", () => {
    // 100 done on day 99, user taps Later, keeps going, starts 200 on day 129 with a 130-day streak.
    const starts = [start(100), start(200, 129)];
    const ev = evaluate(makeLog({ counts: run(130), challengeStarts: starts }), d(129));
    expect(ev.challenge).toMatchObject({ status: "active", activeTier: 200, progress: 130, percent: 65 });
  });

  it("while on 'Later' nothing is active and no progress is shown", () => {
    const ev = evaluate(makeLog({ counts: run(120), challengeStarts: [start(100)] }), d(119));
    expect(ev.challenge).toMatchObject({ status: "awaiting-start", activeTier: null, offeredTier: 200, progress: null });
    expect(ev.streak.current).toBe(120);
  });

  it("starting a tier the streak has already passed completes it at once and offers the next", () => {
    const starts = [start(100), start(200, 249)];
    const ev = evaluate(makeLog({ counts: run(250), challengeStarts: starts }), d(249));
    expect(ev.challenge.completed).toEqual([
      { tier: 100, completedOn: d(99) },
      { tier: 200, completedOn: d(249) },
    ]);
    expect(ev.challenge).toMatchObject({ status: "awaiting-start", offeredTier: 365 });
  });

  it("all four tiers: 100 -> 200 -> 365 -> 1000 ends in 'all-complete'", () => {
    const starts = [start(100), start(200, 99), start(365, 199), start(1000, 364)];
    const ev = evaluate(makeLog({ counts: run(1000), challengeStarts: starts }), d(999));
    expect(ev.challenge.status).toBe("all-complete");
    expect(ev.challenge.offeredTier).toBeNull();
    expect(ev.challenge.completed).toEqual([
      { tier: 100, completedOn: d(99) },
      { tier: 200, completedOn: d(199) },
      { tier: 365, completedOn: d(364) },
      { tier: 1000, completedOn: d(999) },
    ]);
  });

  it("tiers are sequential: a start for a locked tier is ignored", () => {
    const ev = evaluate(makeLog({ counts: run(5), challengeStarts: [start(365)] }), d(4));
    expect(ev.challenge).toMatchObject({ status: "not-started", offeredTier: 100, activeTier: null });
  });

  it("no challenge started yet: offers 100 and shows no progress", () => {
    const ev = evaluate(makeLog({ counts: run(5) }), d(4));
    expect(ev.challenge).toMatchObject({ status: "not-started", offeredTier: 100, progress: null, percent: null });
  });

  it("percent floors, so it never reads 100% before completion", () => {
    const ev = evaluate(makeLog({ counts: run(99), challengeStarts: [start(100)] }), d(98));
    expect(ev.challenge.percent).toBe(99);
    const ev2 = evaluate(makeLog({ counts: run(2), challengeStarts: [start(365)] }), d(1));
    expect(ev2.challenge.percent).toBeNull(); // locked tier ignored
  });
});

describe("3.5 milestones (decision: earned once, by streak day)", () => {
  it("unlocks at 7, 30, 50, 100 on the day the streak reaches them", () => {
    const ev = evaluate(makeLog({ counts: run(100) }), d(99));
    expect(ev.milestones).toEqual([
      { day: 7, achievedOn: d(6) },
      { day: 30, achievedOn: d(29) },
      { day: 50, achievedOn: d(49) },
      { day: 100, achievedOn: d(99) },
    ]);
    expect(ev.nextMilestones).toEqual([200, 365, 1000]);
  });

  it("6 days is not yet Day 7", () => {
    expect(evaluate(makeLog({ counts: run(6) }), d(5)).milestones).toEqual([]);
  });

  it("is reached the moment today's requirement is met (not at midnight)", () => {
    const before = evaluate(makeLog({ counts: [...run(6), 1] }), d(6));
    const after = evaluate(makeLog({ counts: [...run(6), 2] }), d(6));
    expect(before.milestones).toEqual([]);
    expect(after.milestones).toEqual([{ day: 7, achievedOn: d(6) }]);
  });

  it("is NOT earned again after a reset: the first date is kept, with one entry", () => {
    const ev = evaluate(makeLog({ counts: [...run(7), 0, 0, ...run(7)] }), d(15));
    expect(ev.streak.current).toBe(7);
    expect(ev.milestones).toEqual([{ day: 7, achievedOn: d(6) }]);
  });

  it("a held (at-risk) streak does not earn new milestones", () => {
    const ev = evaluate(makeLog({ counts: [...run(6), 0] }), d(7));
    expect(ev.streak.current).toBe(6);
    expect(ev.milestones).toEqual([]);
  });

  it("all seven reach their day: 7/30/50/100/200/365/1000", () => {
    const ev = evaluate(makeLog({ counts: run(1000) }), d(999));
    expect(ev.milestones.map((m) => m.day)).toEqual([7, 30, 50, 100, 200, 365, 1000]);
    expect(ev.nextMilestones).toEqual([]);
  });
});

describe("3.6 restore", () => {
  const tenThenMiss = [...run(10), 0]; // streak 10, day 10 missed

  it("yesterday missed + streak > 0 -> 'at-risk': streak held, restore offered for today only", () => {
    const ev = evaluate(makeLog({ counts: tenThenMiss }), d(11));
    expect(ev.days[10].status).toBe("at-risk");
    expect(ev.streak.current).toBe(10);
    expect(ev.recovery).toEqual({ missedDate: d(10), streakAtStake: 10, canRestore: true, blockedBy: null, expiresOn: d(11) });
    expect(ev.streak).toMatchObject({ ifRestored: 10, ifNotRestored: 0 });
  });

  it("today's success while at risk is parked: it joins the streak only if restored", () => {
    const ev = evaluate(makeLog({ counts: [...tenThenMiss, 2] }), d(11));
    expect(ev.streak.current).toBe(10); // NOT 11: avoids showing 11 then dropping to 1 at midnight
    expect(ev.streak).toMatchObject({ ifRestored: 11, ifNotRestored: 1 });
    expect(ev.totals.completedDays).toBe(11); // the day itself did succeed
  });

  it("restoring preserves the streak and marks the missed day recovered", () => {
    const ev = evaluate(makeLog({ counts: [...tenThenMiss, 2], restores: [restore(10)] }), d(11));
    expect(ev.days[10].status).toBe("restored");
    expect(ev.streak.current).toBe(11);
    expect(ev.recovery).toBeNull();
    expect(ev.breaks).toEqual([]);
  });

  it("a restore never counts as a completed day or a perfect day, and never adds to the streak", () => {
    const withR = evaluate(makeLog({ counts: [...run(10, 4), 0, 2], restores: [restore(10)] }), d(11));
    expect(withR.streak.current).toBe(11); // 10 + today, NOT 12
    expect(withR.totals.completedDays).toBe(11);
    expect(withR.totals.perfectDays).toBe(10);
  });

  it("preserves challenge progress (spec 3.6)", () => {
    const starts = [start(100)];
    const without = evaluate(makeLog({ counts: [...tenThenMiss, 2], challengeStarts: starts }), d(12));
    expect(without.challenge.progress).toBe(1); // missed day 10 is now final, streak 10 -> 0, then day 11 = 1
    const withR = evaluate(makeLog({ counts: [...tenThenMiss, 2, 2], restores: [restore(10)], challengeStarts: starts }), d(12));
    expect(withR.challenge).toMatchObject({ activeTier: 100, progress: 12 });
  });

  it("only YESTERDAY qualifies: the window closes at the end of today", () => {
    // miss on day 10, user opens the app on day 12 (day 11 was fine): too late.
    const ev = evaluate(makeLog({ counts: [...tenThenMiss, 2] }), d(12));
    expect(ev.days[10].status).toBe("missed");
    expect(ev.streak.current).toBe(1);
    expect(ev.recovery).toBeNull();
    expect(restoreAvailability(makeLog({ counts: [...tenThenMiss, 2] }), d(12))).toEqual({ ok: false, code: "nothing-to-restore" });
  });

  it("a forged restore outside the 24h window is ignored and reported", () => {
    const forged = { ...restore(10), usedOn: d(12) }; // used 2 days after
    const ev = evaluate(makeLog({ counts: [...tenThenMiss, 2], restores: [forged] }), d(12));
    expect(ev.days[10].status).toBe("missed");
    expect(ev.streak.current).toBe(1);
    expect(ev.diagnostics.ignoredRestores).toBe(1);
  });

  it("covers ONE missed day: two misses in a row leave nothing to restore", () => {
    const ev = evaluate(makeLog({ counts: [...run(10), 0, 0] }), d(12));
    expect(ev.recovery).toBeNull();
    expect(ev.streak.current).toBe(0);
    expect(restoreAvailability(makeLog({ counts: [...run(10), 0, 0] }), d(12))).toEqual({ ok: false, code: "nothing-to-restore" });
  });

  it("nothing to rescue when there was no streak (a miss on a 0 streak is not 'at risk')", () => {
    const ev = evaluate(makeLog({ counts: [0] }), d(1));
    expect(ev.recovery).toBeNull();
    expect(ev.days[0].status).toBe("missed");
  });

  it("1 restore per calendar month: a second miss the same month breaks at once", () => {
    // Jan 1-4 ok, Jan 5 missed + restored (used Jan 6), Jan 6-19 ok, Jan 20 missed, today Jan 21.
    const counts = [...run(4), 0, ...run(14), 0];
    const ev = evaluate(makeLog({ counts, restores: [restore(4)] }), d(20));
    expect(ev.days[19]).toMatchObject({ date: "2026-01-20", status: "missed" });
    expect(ev.streak.current).toBe(0);
    expect(ev.streak.best).toBe(18);
    expect(ev.recovery).toEqual({ missedDate: d(19), streakAtStake: 18, canRestore: false, blockedBy: "quota-used", expiresOn: d(20) });
    expect(restoreAvailability(makeLog({ counts, restores: [restore(4)] }), d(20))).toEqual({ ok: false, code: "quota-used" });
  });

  it("unused restores don't carry forward, and the quota resets in a new month", () => {
    // Same January restore, but the next miss is Feb 3: February has a fresh restore.
    const counts = [...run(4), 0, ...run(28), 0]; // d33 = Feb 3 missed, today Feb 4
    const ev = evaluate(makeLog({ counts, restores: [restore(4)] }), d(34));
    expect(ev.days[33]).toMatchObject({ date: "2026-02-03", status: "at-risk" });
    expect(ev.recovery?.canRestore).toBe(true);
    expect(ev.streak.current).toBe(32);
  });

  it("a restore used in January is not a February restore (month boundary both ways)", () => {
    // Used on Jan 31 for Jan 30; then Feb 1 is missed and Feb 2 is today: new month, new quota.
    const counts = [...run(29), 0, 2, 0]; // d29 = Jan 30 missed (restored), d30 = Jan 31 ok, d31 = Feb 1 missed
    const ev = evaluate(makeLog({ counts, restores: [restore(29)] }), d(32));
    expect(ev.days[31]).toMatchObject({ date: "2026-02-01", status: "at-risk" });
  });

  it("two stored restores in one month: only the first is honoured", () => {
    const ev = evaluate(makeLog({ counts: [...run(4), 0, 2, 2, 0, 2], restores: [restore(4), restore(7)] }), d(8));
    expect(ev.diagnostics.ignoredRestores).toBe(1);
    expect(ev.days[7].status).toBe("missed");
  });

  it("a reason is required to build the record; the compensation lands on the next Sat/Sun", () => {
    const log = makeLog({ counts: tenThenMiss }); // today d(11) = Mon 2026-01-12
    expect(buildRestore(log, d(11), undefined)).toEqual({ ok: false, code: "reason-required" });
    expect(buildRestore(log, d(11), "Holiday")).toEqual({ ok: false, code: "reason-required" });
    const ok = buildRestore(log, d(11), "Illness");
    expect(ok).toMatchObject({
      ok: true,
      restore: { missedDate: d(10), usedOn: d(11), reason: "Illness", compensation: { dueDate: "2026-01-17" } },
    });
  });

  it("building a restore applies cleanly: feeding it back restores the streak", () => {
    const log = makeLog({ counts: [...tenThenMiss, 2] });
    const built = buildRestore(log, d(11), "Exam");
    if (!built.ok) throw new Error("expected ok");
    const after = evaluate({ ...log, restores: [built.restore] }, d(11));
    expect(after.streak.current).toBe(11);
    expect(after.diagnostics.ignoredRestores).toBe(0);
  });
});

describe("3.7 pause", () => {
  it("streak 75 + a paused day -> next day still 75, challenge unchanged (spec example)", () => {
    const starts = [start(100)];
    const log = makeLog({ counts: [...run(75), 0], pauses: [pause(75)], challengeStarts: starts });
    const ev = evaluate(log, d(76));
    expect(ev.days[75].status).toBe("paused");
    expect(ev.streak.current).toBe(75);
    expect(ev.challenge).toMatchObject({ progress: 75, percent: 75 });
    expect(ev.breaks).toEqual([]);
  });

  it("on the paused day itself: streak unchanged, nothing left to do", () => {
    const ev = evaluate(makeLog({ counts: [...run(75), 0], pauses: [pause(75)] }), d(75));
    expect(ev.todayRecord?.status).toBe("paused");
    expect(ev.streak.current).toBe(75);
    expect(ev.remainingToday).toBe(0);
  });

  it("the streak resumes after the pause", () => {
    const ev = evaluate(makeLog({ counts: [...run(75), 0, 2], pauses: [pause(75)] }), d(76));
    expect(ev.streak.current).toBe(76);
  });

  it("ticking habits on a paused day does NOT advance the streak or progress (spec: 'does not increase')", () => {
    const starts = [start(100)];
    const ev = evaluate(makeLog({ counts: [...run(75), 4], pauses: [pause(75)], challengeStarts: starts }), d(75));
    expect(ev.streak.current).toBe(75);
    expect(ev.challenge.progress).toBe(75);
    expect(ev.totals.completedDays).toBe(75);
    expect(ev.totals.perfectDays).toBe(0);
  });

  it("a pause scheduled for tomorrow is visible as upcoming and doesn't touch today", () => {
    const ev = evaluate(makeLog({ counts: [...run(10), 1], pauses: [pause(11)] }), d(10));
    expect(ev.upcomingPause).toBe(d(11));
    expect(ev.todayRecord?.status).toBe("open");
  });

  it("a pause means yesterday is neutral, so there is no at-risk and no restore prompt", () => {
    const ev = evaluate(makeLog({ counts: [...run(10), 0], pauses: [pause(10)] }), d(11));
    expect(ev.recovery).toBeNull();
    expect(ev.streak.current).toBe(10);
  });

  it("without the pause the same day would have been at risk (the pause is what saves it)", () => {
    const ev = evaluate(makeLog({ counts: [...run(10), 0] }), d(11));
    expect(ev.days[10].status).toBe("at-risk");
  });

  describe("availability: 1 per month, tomorrow only", () => {
    const log = makeLog({ counts: run(10) });
    it("available -> covers tomorrow", () => {
      expect(pauseAvailability(log, d(9))).toEqual({ ok: true, date: d(10) });
    });
    it("quota used this month -> blocked", () => {
      expect(pauseAvailability({ ...log, pauses: [pause(5)] }, d(9))).toEqual({ ok: false, code: "quota-used" });
    });
    it("already scheduled for tomorrow -> says so (clearer than 'quota used')", () => {
      expect(pauseAvailability({ ...log, pauses: [pause(10)] }, d(9))).toEqual({ ok: false, code: "already-scheduled" });
    });
    it("new month -> quota is fresh (does not carry forward)", () => {
      // pause used in January (day 5 = Jan 6); today is Feb 3
      expect(pauseAvailability({ ...log, pauses: [pause(5)] }, d(33))).toEqual({ ok: true, date: d(34) });
    });
    it("a pause created Jan 31 for Feb 1 is charged to JANUARY", () => {
      const p = pause(31); // createdOn d(30) = Jan 31, date d(31) = Feb 1
      expect(pauseAvailability({ ...log, pauses: [p] }, d(30))).toEqual({ ok: false, code: "already-scheduled" });
      expect(pauseAvailability({ ...log, pauses: [p] }, d(31))).toEqual({ ok: true, date: d(32) });
    });
    it("before the start date -> not started", () => {
      expect(pauseAvailability(log, "2025-12-30")).toEqual({ ok: false, code: "not-started" });
    });
    it("a reason is required; the built record is tomorrow's pause", () => {
      expect(buildPause(log, d(9), undefined)).toEqual({ ok: false, code: "reason-required" });
      expect(buildPause(log, d(9), "Travel")).toEqual({ ok: true, pause: { date: d(10), reason: "Travel", createdOn: d(9) } });
    });
    it("a built pause applies cleanly", () => {
      const built = buildPause(log, d(9), "Exam");
      if (!built.ok) throw new Error("expected ok");
      const ev = evaluate({ ...log, pauses: [built.pause] }, d(10));
      expect(ev.todayRecord?.status).toBe("paused");
      expect(ev.diagnostics.ignoredPauses).toBe(0);
    });
    it("a stored pause that doesn't cover 'tomorrow' is ignored and reported", () => {
      const bad = { date: d(12), createdOn: d(10), reason: "Travel" as const };
      const ev = evaluate({ ...log, pauses: [bad] }, d(12));
      expect(ev.diagnostics.ignoredPauses).toBe(1);
      expect(ev.days[12].status).not.toBe("paused");
    });
  });
});

describe("3.8 / 3.10 calendar and perfect days", () => {
  it("heat levels for 4 habits: 0,1,2,3,4 ticks -> levels 0..4", () => {
    const ev = evaluate(makeLog({ counts: [0, 1, 2, 3, 4] }), d(4));
    expect(ev.days.map((x) => x.level)).toEqual([0, 1, 2, 3, 4]);
  });

  it("heat is relative to the day's habit count (Q13): 8 habits", () => {
    const ev = evaluate(makeLog({ habitCount: 8, counts: [1, 2, 3, 4, 5, 6, 7, 8] }), d(7));
    expect(ev.days.map((x) => x.level)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it("a perfect day = ALL habits ticked; counted once per day (spec 3.10)", () => {
    const ev = evaluate(makeLog({ counts: [4, 3, 4, 2] }), d(3));
    expect(ev.days.map((x) => x.perfect)).toEqual([true, false, true, false]);
    expect(ev.totals).toEqual({ completedDays: 4, perfectDays: 2 });
  });

  it("a perfect day is perfect even with a custom habit count (6 of 6)", () => {
    const ev = evaluate(makeLog({ habitCount: 6, counts: [6, 5] }), d(1));
    expect(ev.totals.perfectDays).toBe(1);
  });

  it("total completed days counts only requirement-met days", () => {
    const ev = evaluate(makeLog({ counts: [2, 1, 3, 0, 4] }), d(4));
    expect(ev.totals.completedDays).toBe(3);
  });

  it("each day carries the counts the Day Detail view needs", () => {
    const ev = evaluate(makeLog({ counts: [3] }), d(0));
    expect(ev.days[0]).toEqual({ date: d(0), status: "success", completed: 3, total: 4, required: 2, level: 3, perfect: false });
  });
});

describe("robustness: corrupt, imported or odd data never crashes and is always reported", () => {
  it("rejects an invalid 'today' or start date loudly", () => {
    expect(() => evaluate(makeLog(), "nope")).toThrow(RangeError);
    expect(() => evaluate({ ...makeLog(), startDate: "2026-02-30" }, d(1))).toThrow(RangeError);
  });

  it("merges two entries for the same day and ignores duplicate ids", () => {
    const log = makeLog({
      entries: [
        { date: d(0), completedHabitIds: ["cyber"] },
        { date: d(0), completedHabitIds: ["dsa", "cyber"] },
      ],
    });
    expect(evaluate(log, d(0)).todayRecord).toMatchObject({ completed: 2, status: "success" });
  });

  it("counts and ignores invalid dates, future entries, pre-start entries and unknown habit ids", () => {
    const log = makeLog({
      entries: [
        { date: "2026-02-30", completedHabitIds: ["cyber"] },
        { date: "garbage", completedHabitIds: ["cyber"] },
        { date: d(5), completedHabitIds: ["cyber", "dsa"] }, // future
        { date: "2025-12-25", completedHabitIds: ["cyber", "dsa"] }, // before start
        { date: d(0), completedHabitIds: ["cyber", "ghost", "dsa"] },
      ],
    });
    const ev = evaluate(log, d(0));
    expect(ev.diagnostics).toMatchObject({ invalidEntryDates: 2, futureEntries: 1, beforeStartEntries: 1, ignoredHabitIds: 1 });
    expect(ev.todayRecord?.completed).toBe(2);
  });

  it("ignores habits with bad dates or duplicate ids", () => {
    const hs = [
      ...habits(4),
      { id: "cyber", createdOn: START }, // duplicate id
      { id: "bad", createdOn: "nope" },
      { id: "", createdOn: START },
    ];
    const ev = evaluate(makeLog({ habits: hs, counts: [2] }), d(0));
    expect(ev.diagnostics.ignoredHabits).toBe(3);
    expect(ev.todayRecord?.total).toBe(4);
  });

  it("zero habits can never succeed (no free streak)", () => {
    const ev = evaluate(makeLog({ habits: [], counts: [0, 0] }), d(1));
    expect(ev.streak.current).toBe(0);
    expect(ev.todayRecord).toMatchObject({ total: 0, status: "open", level: 0, perfect: false });
  });

  it("never mutates its input (deep-frozen log)", () => {
    const log = deepFreeze(
      makeLog({
        counts: [...run(10), 0, 2],
        restores: [restore(10)],
        pauses: [pause(3)],
        challengeStarts: [start(100)],
      }),
    );
    expect(() => evaluate(log, d(11))).not.toThrow();
  });

  it("is deterministic: same input, same answer, structurally", () => {
    const log = makeLog({ counts: [...run(30), 0, 2], restores: [restore(30)], challengeStarts: [start(100)] });
    expect(evaluate(log, d(31))).toEqual(evaluate(log, d(31)));
  });

  it("stays fast over a decade of days", () => {
    const log = makeLog({ counts: run(3650), challengeStarts: [start(100)] });
    const t0 = performance.now();
    const ev = evaluate(log, d(3649));
    const ms = performance.now() - t0;
    expect(ev.streak.current).toBe(3650);
    expect(ms).toBeLessThan(250);
  });
});

describe("regression: records stamped in the future are ignored (found by the property tests)", () => {
  it("a restore dated after today does not consume this month's restore quota", () => {
    const tenThenMissAndOne = [...run(10, 2), 0, 2]; // day 10 missed, day 11 fine
    const future = { ...restore(20), usedOn: d(21) }; // Jan 22 "used" while today is Jan 11
    const ev = evaluate(makeLog({ counts: tenThenMissAndOne.slice(0, 11), restores: [future] }), d(11));
    // yesterday (day 10) is missed with streak 10 and no REAL restore used yet: still rescuable
    expect(ev.recovery).toMatchObject({ canRestore: true, missedDate: d(10) });
    expect(ev.streak.current).toBe(10);
    expect(ev.diagnostics.ignoredRestores).toBe(1);
  });
  it("a pause created after today is ignored and reported", () => {
    const future: Pause = { date: d(31), createdOn: d(30), reason: "Travel" };
    const ev = evaluate(makeLog({ counts: run(5), pauses: [future] }), d(4));
    expect(ev.diagnostics.ignoredPauses).toBe(1);
    expect(ev.upcomingPause).toBeNull();
  });
});
