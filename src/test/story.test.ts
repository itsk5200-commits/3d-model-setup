import { describe, expect, it } from "vitest";
import { circleBlocked } from "@/game/sim/collision";
import { PLAYER_RADIUS } from "@/game/sim/player";
import {
  advanceDialogue,
  arriveIn,
  canChangeClothes,
  canCheckFridge,
  changeClothes,
  checkFridge,
  createStory,
  currentLine,
  refuseCloset,
  refuseGoingOut,
  stepFridgeScene,
} from "@/game/sim/story";

describe("opening dialogue", () => {
  it("shows Elise's two lines in order when the game starts", () => {
    const s = createStory();
    expect(currentLine(s)).toEqual({ speaker: "Elise", text: "Ughh, another day.. just great.." });
    advanceDialogue(s);
    expect(currentLine(s)).toEqual({
      speaker: "Elise",
      text: "Guess I should see what we have for breakfast",
    });
  });

  it("adds the quest \"Check the fridge\" once the dialogue is over, not before", () => {
    const s = createStory();
    expect(s.quests).toEqual([]);
    advanceDialogue(s);
    expect(s.quests).toEqual([]);
    advanceDialogue(s);
    expect(currentLine(s)).toBeNull();
    expect(s.quests).toEqual([{ id: "fridge", title: "Check the fridge", done: false }]);
  });
});

describe("checking the fridge", () => {
  const atFridge = { room: "living" as const, x: 1.95, z: -3.7 };

  it("finishes the quest at once, with a single press", () => {
    const s = createStory();
    advanceDialogue(s);
    advanceDialogue(s);
    expect(checkFridge(s, atFridge.room, atFridge.x, atFridge.z)).toBe(true);
    expect(s.quests).toEqual([{ id: "fridge", title: "Check the fridge", done: true }]);
    // once she has talked about it, the fridge no longer answers
    stepFridgeScene(s, 3.4);
    while (currentLine(s)) advanceDialogue(s);
    expect(canCheckFridge(s, atFridge.room, atFridge.x, atFridge.z)).toBe(false);
  });

  it("plays the clip, freezes at 3.4 s until the text is finished, then hands back control", () => {
    const s = createStory();
    advanceDialogue(s);
    advanceDialogue(s);
    expect(s.fridgeScene).toBeNull();
    checkFridge(s, atFridge.room, atFridge.x, atFridge.z);
    expect(stepFridgeScene(s, 3.3)).toBe(false);
    expect(s.fridgeScene).toBeCloseTo(3.3);
    expect(currentLine(s)).toBeNull();
    // the text starts once, as the clip freezes, and the clip never runs past 3.4 s
    expect(stepFridgeScene(s, 0.25)).toBe(true);
    expect(stepFridgeScene(s, 10)).toBe(false);
    expect(s.fridgeScene).toBe(3.4);
    while (currentLine(s)) {
      expect(s.fridgeScene).toBe(3.4);
      advanceDialogue(s);
    }
    expect(s.fridgeScene).toBeNull();
  });

  it("says her two lines, then adds \"Change your clothes\" and \"Get to the store\"", () => {
    const s = createStory();
    advanceDialogue(s);
    advanceDialogue(s);
    checkFridge(s, atFridge.room, atFridge.x, atFridge.z);
    stepFridgeScene(s, 3.4);
    expect(currentLine(s)).toEqual({ speaker: "Elise", text: "Hmm, there's barely anything in here" });
    advanceDialogue(s);
    expect(currentLine(s)).toEqual({ speaker: "Elise", text: "Guess I should visit the grocery store" });
    // the new quests wait for the end of the text
    expect(s.quests.map((q) => q.title)).toEqual(["Check the fridge"]);
    advanceDialogue(s);
    expect(currentLine(s)).toBeNull();
    expect(s.quests).toEqual([
      { id: "clothes", title: "Change your clothes", done: false },
      { id: "store", title: "Get to the store", done: false },
    ]);
  });

  it("finishes \"Change your clothes\" when she picks something other than her pajamas", () => {
    const s = createStory();
    // nothing to finish before the quest exists
    expect(changeClothes(s, "casual")).toBe(false);
    advanceDialogue(s);
    advanceDialogue(s);
    checkFridge(s, atFridge.room, atFridge.x, atFridge.z);
    stepFridgeScene(s, 3.4);
    while (currentLine(s)) advanceDialogue(s);
    expect(changeClothes(s, "pajamas")).toBe(false);
    expect(changeClothes(s, "casual")).toBe(true);
    expect(s.quests).toEqual([
      { id: "clothes", title: "Change your clothes", done: true },
      { id: "store", title: "Get to the store", done: false },
    ]);
  });

  it("does nothing before the quest exists, away from the fridge, or in the bedroom", () => {
    const early = createStory();
    expect(checkFridge(early, atFridge.room, atFridge.x, atFridge.z)).toBe(false);
    const s = createStory();
    advanceDialogue(s);
    advanceDialogue(s);
    expect(checkFridge(s, "living", 0, 0)).toBe(false);
    expect(checkFridge(s, "bedroom", atFridge.x, atFridge.z)).toBe(false);
    expect(s.quests[0]?.done).toBe(false);
  });

  it("can be reached: the floor in front of the fridge is free and the fridge is solid", () => {
    expect(circleBlocked(atFridge.x, atFridge.z, PLAYER_RADIUS, "living")).toBe(false);
    expect(circleBlocked(1.95, -4.4, PLAYER_RADIUS, "living")).toBe(true);
  });
});

describe("changing clothes waits for the fridge", () => {
  const afterIntro = () => {
    const s = createStory();
    while (s.line !== null) advanceDialogue(s);
    return s;
  };

  it("refuses the closet before the fridge is opened, with her line", () => {
    const s = afterIntro();
    expect(canChangeClothes(s)).toBe(false);
    expect(refuseCloset(s)).toBe(true);
    expect(currentLine(s)?.text).toBe("Now is not the time for changing clothes!");
    advanceDialogue(s);
    expect(s.line).toBeNull();
    // the fridge quest is still the one on screen
    expect(s.quests.map((q) => q.id)).toEqual(["fridge"]);
  });

  it("lets her change once the fridge is opened", () => {
    const s = afterIntro();
    expect(checkFridge(s, "living", 2, -3.6)).toBe(true);
    expect(canChangeClothes(s)).toBe(true);
    expect(refuseCloset(s)).toBe(false);
    expect(s.line).toBeNull();
  });
});

describe("getting to the store", () => {
  it("says her line at the front door when she is not dressed for it", () => {
    const s = createStory();
    while (s.line !== null) advanceDialogue(s);
    expect(refuseGoingOut(s)).toBe(true);
    expect(currentLine(s)).toEqual({ speaker: "Elise", text: "I can't go out wearing this" });
    advanceDialogue(s);
    expect(s.line).toBeNull();
    expect(s.quests.map((q) => q.id)).toEqual(["fridge"]);
  });

  it("finishes \"Get to the store\" when she arrives in the store, and nowhere else", () => {
    const s = createStory();
    while (s.line !== null) advanceDialogue(s);
    checkFridge(s, "living", 2, -3.6);
    stepFridgeScene(s, 3.4);
    while (currentLine(s)) advanceDialogue(s);
    expect(arriveIn(s, "bedroom")).toBe(false);
    expect(arriveIn(s, "store")).toBe(true);
    expect(s.quests.find((q) => q.id === "store")?.done).toBe(true);
    expect(arriveIn(s, "store")).toBe(false);
  });
});
