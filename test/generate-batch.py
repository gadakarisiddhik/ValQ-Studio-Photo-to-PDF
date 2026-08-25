#!/usr/bin/env python3
"""
Batch image generator for testing 100, 500, and 1000 images.
"""
import os
import sys
from PIL import Image, ImageDraw

def generate_batch(count=1000):
    test_dir = os.path.dirname(os.path.abspath(__file__))
    batch_dir = os.path.join(test_dir, f"batch_{count}")
    os.makedirs(batch_dir, exist_ok=True)
    print(f"Generating {count} test images in {batch_dir}...")

    base_img = Image.new("RGB", (400, 300), color=(30, 41, 59))
    draw = ImageDraw.Draw(base_img)
    draw.rectangle([5, 5, 395, 295], outline=(139, 92, 246), width=2)
    draw.text((20, 20), "ValQ Studio Batch Item", fill=(255, 255, 255))

    for i in range(1, count + 1):
        img = base_img.copy()
        d = ImageDraw.Draw(img)
        d.text((20, 60), f"Photo #{i:04d} of {count}", fill=(6, 182, 212))
        d.text((20, 100), f"Orientation: {'Landscape' if i % 2 == 0 else 'Portrait'}", fill=(16, 185, 129))
        
        if i % 2 != 0:
            # Rotate to make some portrait
            img = img.rotate(90, expand=True)

        fmt = "JPEG" if i % 3 == 0 else ("PNG" if i % 3 == 1 else "WEBP")
        ext = "jpg" if fmt == "JPEG" else fmt.lower()
        img.save(os.path.join(batch_dir, f"batch_img_{i:04d}.{ext}"), format=fmt, quality=70)
        
        if i % 100 == 0 or i == count:
            print(f"  Generated {i}/{count} images...")

    print(f"Successfully generated {count} test images.")

if __name__ == "__main__":
    count = int(sys.argv[1]) if len(sys.argv) > 1 else 100
    generate_batch(count)
