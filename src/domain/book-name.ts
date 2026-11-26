export function validateBookName(input: string): string {
  const name = input.trim();
  if (!name || name === "." || name === ".." || /[\\/\u0000-\u001f]/.test(name)) {
    throw new Error("Enter a ledger name without slashes or control characters.");
  }
  return name;
}
