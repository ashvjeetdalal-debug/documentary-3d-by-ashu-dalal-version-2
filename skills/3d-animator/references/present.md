# Present as a Reel (Cross-Platform)

## Cross-Platform Composite (`kit/present/laptop_reel.py`)
Works natively on Windows, Mac, and Linux. Supports both flat screen rectangles and angled 4-corner perspective homography:

```bash
# Measure phone hand shake (handles iPhone/Android rotation metadata automatically)
python kit/present/phone_motion.py phone.mp4 motion.csv 2 30

# Flat laptop screen
python kit/present/laptop_reel.py --photo laptop.png --film out/final.mp4 --rect 142,636,790,490 --motion motion.csv --overlay overlay.png --out out/reel.mp4

# Angled / tilted laptop screen (4 corners: TL, TR, BR, BL)
python kit/present/laptop_reel.py --photo angled.png --film out/final.mp4 --corners 160,640,930,610,950,1080,140,1100 --motion motion.csv --out out/reel.mp4
```

- `handheld.py` uses smooth ping-pong mirroring so hand motion never freezes even if the film is longer than `motion.csv`.
