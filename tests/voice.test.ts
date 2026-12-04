import { describe, expect, it } from "vitest";
import { naturalSpeech, speechChunks } from "@/lib/voice";

describe("natural speech", () => {
  it("turns symbols into words a voice can say", () => {
    expect(naturalSpeech("sin(x) = x^2 + 3")).toBe("sine of x equals x squared plus 3");
    expect(naturalSpeech("The area is πr^2.")).toBe("The area is pi r squared.");
  });

  it("splits narration into phrases with breathing room", () => {
    const chunks = speechChunks("Hello there. This is a test.");
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toMatchObject({ text: "Hello there.", offset: 0, pause: 240 });
    expect(chunks[1]).toMatchObject({ text: "This is a test.", offset: 13, pause: 240 });
  });

  it("keeps decimal points inside a phrase", () => {
    const chunks = speechChunks("Pi is about 3.14. That is close enough.");
    expect(chunks.map((chunk) => chunk.text)).toEqual(["Pi is about 3.14.", "That is close enough."]);
  });
});
