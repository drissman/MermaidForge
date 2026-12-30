import mermaid from "mermaid";

export type DiagramTheme = "default" | "neutral" | "dark" | "forest" | "base";
export type OutputFormat = "svg" | "png";

export interface DiagramOptions {
  theme: DiagramTheme;
  scale: number;
  width?: number;
  height?: number;
  background: string | null;
}

export interface RenderedDiagram {
  base64: string;
  previewUrl: string;
  width: number;
  height: number;
}

const MAX_DIMENSION = 10_000;
const MAX_PIXELS = 25_000_000;
let renderSequence = 0;

export function computeOutputSize(
  baseWidth: number,
  baseHeight: number,
  scale: number,
  requestedWidth?: number,
  requestedHeight?: number,
): { width: number; height: number } {
  if (
    ![baseWidth, baseHeight, scale].every(Number.isFinite) ||
    (requestedWidth !== undefined && !Number.isFinite(requestedWidth)) ||
    (requestedHeight !== undefined && !Number.isFinite(requestedHeight)) ||
    baseWidth <= 0 ||
    baseHeight <= 0 ||
    scale <= 0
  ) {
    throw new Error("Les dimensions et l’échelle du diagramme sont invalides.");
  }

  let width: number;
  let height: number;

  if (requestedWidth !== undefined && requestedHeight !== undefined) {
    width = requestedWidth;
    height = requestedHeight;
  } else if (requestedWidth !== undefined) {
    width = requestedWidth;
    height = requestedWidth * (baseHeight / baseWidth);
  } else if (requestedHeight !== undefined) {
    width = requestedHeight * (baseWidth / baseHeight);
    height = requestedHeight;
  } else {
    width = baseWidth * scale;
    height = baseHeight * scale;
  }

  width = Math.round(width);
  height = Math.round(height);

  if (
    width < 1 ||
    height < 1 ||
    width > MAX_DIMENSION ||
    height > MAX_DIMENSION
  ) {
    throw new Error(
      `Les dimensions doivent être comprises entre 1 et ${MAX_DIMENSION} pixels.`,
    );
  }
  if (width * height > MAX_PIXELS) {
    throw new Error(
      `L’image dépasse la limite de ${MAX_PIXELS.toLocaleString("fr-FR")} pixels.`,
    );
  }

  return { width, height };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + chunkSize),
    );
  }
  return btoa(binary);
}

function svgToBase64(svg: string): string {
  return bytesToBase64(new TextEncoder().encode(svg));
}

function parseSvgSize(svgElement: SVGSVGElement): {
  width: number;
  height: number;
} {
  const viewBox = svgElement
    .getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (
    viewBox?.length === 4 &&
    viewBox.every(Number.isFinite) &&
    viewBox[2] > 0 &&
    viewBox[3] > 0
  ) {
    return { width: viewBox[2], height: viewBox[3] };
  }

  const width = Number.parseFloat(svgElement.getAttribute("width") ?? "");
  const height = Number.parseFloat(svgElement.getAttribute("height") ?? "");
  if (
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
  ) {
    return { width, height };
  }

  throw new Error("Le SVG généré ne contient pas de dimensions exploitables.");
}

function applyBackground(
  svgElement: SVGSVGElement,
  background: string | null,
): void {
  if (!background) return;
  if (!/^#[0-9a-fA-F]{6}$/.test(background)) {
    throw new Error("La couleur de fond doit utiliser le format #RRVVBB.");
  }

  const viewBox = svgElement
    .getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const [x = 0, y = 0, width = 100, height = 100] =
    viewBox?.length === 4 ? viewBox : [];
  const rectangle = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "rect",
  );
  rectangle.setAttribute("x", String(x));
  rectangle.setAttribute("y", String(y));
  rectangle.setAttribute("width", String(width));
  rectangle.setAttribute("height", String(height));
  rectangle.setAttribute("fill", background);
  svgElement.insertBefore(rectangle, svgElement.firstChild);
}

async function renderSvg(
  code: string,
  options: DiagramOptions,
): Promise<{ svg: string; width: number; height: number }> {
  const cleanCode = code.replace(/^\uFEFF/, "").trim();
  if (!cleanCode) throw new Error("Le code Mermaid est vide.");

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: options.theme,
    fontFamily: "DejaVu Sans, Liberation Sans, Arial, sans-serif",
    deterministicIds: true,
    deterministicIDSeed: "mermaidforge",
    flowchart: { useMaxWidth: false },
  });

  await mermaid.parse(cleanCode);
  renderSequence += 1;
  const { svg } = await mermaid.render(
    `mermaidforge-${renderSequence}`,
    cleanCode,
  );
  const documentSvg = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = documentSvg.documentElement;

  if (
    root.namespaceURI !== "http://www.w3.org/2000/svg" ||
    root.localName !== "svg"
  ) {
    throw new Error("Mermaid n’a pas produit un document SVG valide.");
  }
  const svgElement = root as unknown as SVGSVGElement;
  if (documentSvg.querySelector("parsererror")) {
    throw new Error("Le SVG produit par Mermaid est mal formé.");
  }

  const baseSize = parseSvgSize(svgElement);
  const outputSize = computeOutputSize(
    baseSize.width,
    baseSize.height,
    options.scale,
    options.width,
    options.height,
  );

  svgElement.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svgElement.setAttribute("width", String(outputSize.width));
  svgElement.setAttribute("height", String(outputSize.height));
  svgElement.style.maxWidth = "none";
  applyBackground(svgElement, options.background);

  const serialized = new XMLSerializer().serializeToString(svgElement);
  return {
    svg: `<?xml version="1.0" encoding="UTF-8"?>\n${serialized}`,
    ...outputSize,
  };
}

async function rasterizePng(
  svg: string,
  width: number,
  height: number,
  background: string | null,
): Promise<string> {
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const objectUrl = URL.createObjectURL(svgBlob);

  try {
    const image = new Image();
    const loaded = new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(new Error("Impossible de rasteriser le SVG en PNG."));
    });
    image.src = objectUrl;
    await loaded;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context)
      throw new Error("Le contexte graphique PNG est indisponible.");

    if (background) {
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(image, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("La génération du PNG a échoué."));
      }, "image/png");
    });

    return bytesToBase64(new Uint8Array(await pngBlob.arrayBuffer()));
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function renderDiagram(
  code: string,
  format: OutputFormat,
  options: DiagramOptions,
): Promise<RenderedDiagram> {
  const { svg, width, height } = await renderSvg(code, options);
  const base64 =
    format === "svg"
      ? svgToBase64(svg)
      : await rasterizePng(svg, width, height, options.background);

  const mimeType = format === "svg" ? "image/svg+xml" : "image/png";
  return {
    base64,
    previewUrl: `data:${mimeType};base64,${base64}`,
    width,
    height,
  };
}
