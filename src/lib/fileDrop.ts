interface ReadableFile {
  text(): Promise<string>;
}

export async function readDroppedFile(
  file: ReadableFile,
  onLoad: (content: string) => void,
  onError: (error: unknown) => void,
): Promise<void> {
  let content: string;
  try {
    content = await file.text();
  } catch (error) {
    onError(error);
    return;
  }
  onLoad(content);
}
