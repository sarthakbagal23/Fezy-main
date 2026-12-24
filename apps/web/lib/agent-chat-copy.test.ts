import { describe, expect, it } from "vitest";
import {
  CONFIRMATION_ACKNOWLEDGEMENTS,
  PRESET_ACKNOWLEDGEMENTS,
  intentCopy,
  isApproval,
  isDecline,
  isExplicitYes,
  isPublishRequest,
  pickConfirmation,
  pickPresetAcknowledgement
} from "./agent-chat-copy";

describe("agent chat copy", () => {
  it("selects only local preset acknowledgements and avoids the previous one", () => {
    const previous = PRESET_ACKNOWLEDGEMENTS[0];
    const response = pickPresetAcknowledgement(previous, 0);

    expect(PRESET_ACKNOWLEDGEMENTS).toContain(response);
    expect(response).not.toBe(previous);
  });

  it("answers a yes from its own list", () => {
    const presets: readonly string[] = PRESET_ACKNOWLEDGEMENTS;
    for (const phrase of CONFIRMATION_ACKNOWLEDGEMENTS) expect(presets).not.toContain(phrase);
    expect(pickConfirmation(CONFIRMATION_ACKNOWLEDGEMENTS[0], 0)).toBe(CONFIRMATION_ACKNOWLEDGEMENTS[1]);
  });

  it("recognises a go-ahead however it's said", () => {
    for (const text of [
      "yes", "Yep!", "ok", "bet", "sounds good", "Looks great 🔥", "that's perfect", "love it, go ahead", "awesome", "yeah make it",
      "ok cool do it", "approved", "LGTM", "let's go", "ship it", "launch it now", "perfect, thanks", "yes please", "im good with that"
    ]) {
      expect(isApproval(text), text).toBe(true);
    }
  });

  it("doesn't mistake a change or a new request for a go-ahead", () => {
    for (const text of [
      "looks good but make it blue", "make it pink", "yes and add a slide about pricing", "make a carousel", "thanks", "please",
      "can you launch a site for my bakery", "good morning", "now", "no", "launch video for my app", ""
    ]) {
      expect(isApproval(text), text).toBe(false);
    }
  });

  it("only publishes when told to", () => {
    for (const text of ["launch it", "ship it", "yes publish it", "deploy", "go live", "put it online", "perfect, launch it"]) {
      expect(isPublishRequest(text), text).toBe(true);
    }
    for (const text of ["looks good", "yes", "launch a video for my app", "put a form on it"]) {
      expect(isPublishRequest(text), text).toBe(false);
    }
  });

  it("wants a plain yes before anything permanent", () => {
    for (const text of ["yes", "Yes, delete it", "do it", "go ahead please", "confirm"]) expect(isExplicitYes(text), text).toBe(true);
    for (const text of ["cool", "nice", "ok thanks", "bet", "yes but only the old ones"]) expect(isExplicitYes(text), text).toBe(false);
  });

  it("recognises a no", () => {
    for (const text of ["no", "Nah.", "never mind", "cancel that", "no thanks", "don't"]) expect(isDecline(text), text).toBe(true);
    for (const text of ["no, make it blue", "not sure", "yes"]) expect(isDecline(text), text).toBe(false);
  });

  it("turns the internal code-update intent into natural approval language", () => {
    expect(
      intentCopy({ skill: "codebase-patcher", action: "commit_file", parameters: {} }).request
    ).toBe("Want me to update the code?");
  });

  it("uses viral-reel language instead of the generic fallback", () => {
    const copy = intentCopy({ skill: "viral-reel", action: "create_video", parameters: {} });

    expect(copy.running).toBe("Making the viral reel now.");
  });

  it("does not expose unknown action identifiers in the fallback copy", () => {
    const copy = intentCopy({ skill: "internal-tool", action: "do_the_thing", parameters: {} });

    expect(copy.request).not.toContain("internal-tool");
    expect(copy.request).not.toContain("do_the_thing");
  });

  it("has local copy for every video action", () => {
    for (const skill of ["viral-reel", "launch-video"]) {
      for (const action of ["draft_brief", "create_video", "edit_video"]) {
        const copy = intentCopy({ skill, action, parameters: {} });
        expect(copy.request).not.toBe("Want me to take care of it?");
      }
    }
  });
});
