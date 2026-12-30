import { describe, expect, it } from "vitest";
import { computeOutputSize } from "./diagram";

describe("computeOutputSize", () => {
  it("applique l’échelle aux dimensions automatiques", () => {
    expect(computeOutputSize(800, 600, 2)).toEqual({
      width: 1600,
      height: 1200,
    });
  });

  it("conserve les proportions avec une largeur personnalisée", () => {
    expect(computeOutputSize(800, 600, 1, 400)).toEqual({
      width: 400,
      height: 300,
    });
  });

  it("conserve les proportions avec une hauteur personnalisée", () => {
    expect(computeOutputSize(800, 600, 1, undefined, 200)).toEqual({
      width: 267,
      height: 200,
    });
  });

  it("respecte deux dimensions personnalisées", () => {
    expect(computeOutputSize(800, 600, 3, 640, 480)).toEqual({
      width: 640,
      height: 480,
    });
  });

  it("refuse les dimensions excessives", () => {
    expect(() => computeOutputSize(800, 600, 1, 10001)).toThrow("10000");
    expect(() => computeOutputSize(10000, 10000, 1)).toThrow("pixels");
  });

  it("refuse les dimensions sources invalides", () => {
    expect(() => computeOutputSize(0, 600, 1)).toThrow("dimensions");
  });

  it("rejette NaN comme largeur demandée", () => {
    expect(() => computeOutputSize(800, 600, 1, Number.NaN)).toThrow(
      "invalides",
    );
  });

  it("rejette Infinity comme largeur demandée", () => {
    expect(() => computeOutputSize(800, 600, 1, Infinity)).toThrow("invalides");
  });

  it("rejette -Infinity comme largeur demandée", () => {
    expect(() => computeOutputSize(800, 600, 1, -Infinity)).toThrow(
      "invalides",
    );
  });

  it("rejette NaN comme hauteur demandée", () => {
    expect(() => computeOutputSize(800, 600, 1, undefined, Number.NaN)).toThrow(
      "invalides",
    );
  });

  it("rejette Infinity comme hauteur demandée", () => {
    expect(() => computeOutputSize(800, 600, 1, undefined, Infinity)).toThrow(
      "invalides",
    );
  });

  it("rejette -Infinity comme hauteur demandée", () => {
    expect(() => computeOutputSize(800, 600, 1, undefined, -Infinity)).toThrow(
      "invalides",
    );
  });
});
