"""アプリで使う字だけに絞った書体を作る。

使い方: python3 scripts/fonts.py <Zen Old Mincho Black.ttf> <Zen Kaku Gothic New Medium.ttf> <同 Bold.ttf>
書体は Google Fonts（SIL Open Font License 1.1）から取得する。文面を変えたら実行し直すこと。
"""
import pathlib
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parent.parent
out = root / "src/fonts"
used = set()
for pat in ("src/**/*.ts", "src/**/*.tsx", "index.html"):
    for f in root.glob(pat):
        used |= set(f.read_text(encoding="utf8"))
kana = {chr(c) for a, b in ((0x20, 0x7E), (0x3000, 0x30FF), (0xFF01, 0xFF5E)) for c in range(a, b + 1)}
base = {c for c in used | kana if c.isprintable()}
# 利用者が立法するときの漢字。JIS第一水準を、必要になったときだけ読み込む別ファイルに置く。
level1 = set()
for hi in range(0xB0, 0xD0):
    for lo in range(0xA1, 0xFF):
        try:
            level1.add(bytes((hi, lo)).decode("euc_jp"))
        except UnicodeDecodeError:
            pass


def cut(src, name, chars):
    listing = pathlib.Path(sys.argv[0]).with_suffix(".chars")
    listing.write_text("".join(sorted(chars)), encoding="utf8")
    try:
        subprocess.run(
            ["pyftsubset", src, f"--text-file={listing}", f"--output-file={out / name}", "--flavor=woff2", "--layout-features=vert,vrt2,vkrn,kern,palt,ccmp,locl"],
            check=True,
        )
    finally:
        listing.unlink()
    print(name, len(chars), "字", (out / name).stat().st_size // 1024, "KB")


mincho, medium, bold = sys.argv[1:4]
(out / "chars.txt").write_text("".join(sorted(base)), encoding="utf8")  # 漏れの検査に使う
cut(mincho, "mincho-base.woff2", base)
cut(mincho, "mincho-ext.woff2", level1 - base)
cut(medium, "gothic-500.woff2", base)
cut(bold, "gothic-700.woff2", base)
