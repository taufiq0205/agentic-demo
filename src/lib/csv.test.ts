import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("quotes every field and ends rows with CRLF", () => {
    expect(toCsv([["name", "email"], ["ali", "ali@student.com"]])).toBe(
      '"name","email"\r\n"ali","ali@student.com"\r\n',
    );
  });

  it("keeps commas inside a field", () => {
    expect(toCsv([["Hall A, Level 2"]])).toBe('"Hall A, Level 2"\r\n');
  });

  it("doubles quotes inside a field", () => {
    expect(toCsv([['say "hi"']])).toBe('"say ""hi"""\r\n');
  });

  it("keeps newlines inside a quoted field", () => {
    expect(toCsv([["line1\nline2"]])).toBe('"line1\nline2"\r\n');
  });

  it.each(["=", "+", "-", "@", "\t", "\r"])("prefixes a quote to a cell starting with %j", (char) => {
    expect(toCsv([[`${char}SUM(A1)`]])).toBe(`"'${char}SUM(A1)"\r\n`);
  });

  it("does not prefix a formula character later in the cell", () => {
    expect(toCsv([["a=b"]])).toBe('"a=b"\r\n');
  });

  it("prefixes and escapes together", () => {
    expect(toCsv([['=HYPERLINK("x")']])).toBe('"\'=HYPERLINK(""x"")"\r\n');
  });
});
