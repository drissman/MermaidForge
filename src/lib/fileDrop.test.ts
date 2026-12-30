import { describe, expect, it } from "vitest";
import { readDroppedFile } from "./fileDrop";

describe("readDroppedFile", () => {
  it("transmet une erreur de lecture au gestionnaire d’erreur", async () => {
    const readError = new Error("Erreur E/S simulée");
    const errors: unknown[] = [];
    const file = { text: () => Promise.reject(readError) };

    await readDroppedFile(
      file,
      () => {},
      (error) => errors.push(error),
    );

    expect(errors).toEqual([readError]);
  });

  it("ne modifie pas le contenu courant quand la lecture échoue", async () => {
    const file = {
      text: () => Promise.reject(new Error("Erreur E/S simulée")),
    };
    const state: {
      mermaidCode: string;
      sourcePath: string | null;
      sourceStem: string;
      preview: string | null;
    } = {
      mermaidCode: "flowchart TD\n  A --> B",
      sourcePath: "/tmp/original.mmd",
      sourceStem: "original",
      preview: "aperçu existant",
    };
    const originalState = { ...state };

    await readDroppedFile(
      file,
      (content) => {
        state.mermaidCode = content;
        state.sourcePath = null;
        state.sourceStem = "remplacé";
        state.preview = null;
      },
      () => {},
    );

    expect(state).toEqual(originalState);
  });
});
