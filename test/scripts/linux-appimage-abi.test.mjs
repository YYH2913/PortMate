import { describe, expect, it } from "vitest";
import { appImageAbiViolations } from "../tooling/linux-appimage-abi-check.mjs";

describe("Linux AppImage ABI", () => {
  it("checks required versions without counting symbols defined by a library", () => {
    expect(appImageAbiViolations(`
Version definition section '.gnu.version_d' contains 1 entry:
  0x001c: Rev: 1  Flags: none  Index: 2  Cnt: 1  Name: GLIBCXX_3.4.33

Version needs section '.gnu.version_r' contains 2 entries:
  0x0020:   Name: GLIBC_2.9  Flags: none  Version: 6
  0x0030:   Name: GLIBC_2.35  Flags: none  Version: 5
  0x0040:   Name: GLIBCXX_3.4.30  Flags: none  Version: 4
  0x0050:   Name: CXXABI_1.3.13  Flags: none  Version: 3
  0x0060:   Name: CXXABI_TM_1  Flags: none  Version: 2
`)).toEqual([]);
  });

  it("flags newer host libc and C++ symbols anywhere in the image", () => {
    expect(appImageAbiViolations(`
Version needs section '.gnu.version_r' contains 3 entries:
  0x0020:   Name: GLIBC_2.39  Flags: none  Version: 9
  0x0030:   Name: GLIBCXX_3.4.31  Flags: none  Version: 8
  0x0040:   Name: CXXABI_1.3.14  Flags: none  Version: 7
  0x0050:   Name: GLIBC_PRIVATE  Flags: none  Version: 6
  0x0060:   Name: GLIBC_2.39  Flags: none  Version: 5
`)).toEqual(["GLIBC_2.39", "GLIBCXX_3.4.31", "CXXABI_1.3.14", "GLIBC_PRIVATE"]);
    expect(appImageAbiViolations("No version information found in this file.")).toEqual([]);
  });
});
