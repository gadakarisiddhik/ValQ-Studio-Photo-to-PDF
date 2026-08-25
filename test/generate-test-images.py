#!/usr/bin/env python3
"""
ValQ Studio Photo to PDF - Test Image Generator
Generates realistic synthetic datasets for testing 1, 10, 100, 500, and 1000 images,
including mixed formats (JPG, PNG, WEBP), portrait & landscape orientations, and corrupted files.
"""

import os
import random
from PIL import Image, ImageDraw, ImageFont

TEST_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(TEST_DIR, "sample_images")
os.makedirs(DATA_DIR, exist_ok=True)

COLORS = [
    (139, 92, 246),  # ValQ Violet
    (99, 102, 241),  # Indigo
    (6, 182, 212),   # Cyan
    (16, 185, 129),  # Emerald
    (245, 158, 11),  # Amber
    (239, 68, 68),   # Rose
    (59, 130, 246),  # Blue
    (236, 72, 153),  # Pink
]

def generate_image(index, width, height, fmt="JPEG", label=None):
    img = Image.new("RGB", (width, height), color=(15, 23, 42))
    draw = ImageDraw.Draw(img)

    # Gradient-like background pattern
    color1 = random.choice(COLORS)
    color2 = random.choice(COLORS)

    for y in range(0, height, 4):
        ratio = y / height
        r = int(color1[0] * (1 - ratio) + color2[0] * ratio)
        g = int(color1[1] * (1 - ratio) + color2[1] * ratio)
        b = int(color1[2] * (1 - ratio) + color2[2] * ratio)
        draw.line([(0, y), (width, y)], fill=(r, g, b), width=4)

    # Draw border
    draw.rectangle([10, 10, width - 10, height - 10], outline=(255, 255, 255), width=3)

    # Draw text info
    text = label or f"ValQ Studio Test #{index}\n{width}x{height} - {fmt}\nOffline Test Photo"
    draw.text((30, 40), text, fill=(255, 255, 255))

    ext = "jpg" if fmt == "JPEG" else fmt.lower()
    filename = f"photo_{index:04d}_{width}x{height}.{ext}"
    filepath = os.path.join(DATA_DIR, filename)

    img.save(filepath, format=fmt, quality=85)
    return filepath

def main():
    print(f"Generating test image dataset in {DATA_DIR}...")

    # 1. Generate 10 mixed sample images (portrait, landscape, square, jpg, png, webp)
    specs = [
        (800, 600, "JPEG"),   # Landscape JPG
        (600, 800, "JPEG"),   # Portrait JPG
        (1024, 768, "PNG"),   # Landscape PNG
        (768, 1024, "PNG"),   # Portrait PNG
        (800, 800, "WEBP"),   # Square WEBP
        (1200, 800, "JPEG"),  # Large Landscape JPG
        (800, 1200, "JPEG"),  # Tall Portrait JPG
        (640, 480, "PNG"),    # Standard PNG
        (500, 500, "WEBP"),   # Medium WEBP
        (1920, 1080, "JPEG")  # 1080p Landscape JPG
    ]

    for idx, (w, h, fmt) in enumerate(specs, 1):
        p = generate_image(idx, w, h, fmt=fmt)
        print(f"  [+] Created {os.path.basename(p)}")

    # 2. Create a corrupted file for error resilience testing
    corrupted_path = os.path.join(DATA_DIR, "corrupted_test_image.jpg")
    with open(corrupted_path, "wb") as f:
        f.write(b"NOT_A_VALID_IMAGE_HEADER_CORRUPTED_DATA_123456789")
    print(f"  [+] Created corrupted test file: {os.path.basename(corrupted_path)}")

    print(f"\nGenerated sample images successfully.")

if __name__ == "__main__":
    main()
