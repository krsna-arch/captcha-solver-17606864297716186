"use strict";

const form = document.getElementById('captcha-form');
const captchaUrlInput = document.getElementById('captcha-url');
const captchaSection = document.getElementById('captcha-section');
const captchaImage = document.getElementById('captcha-image');
const solveBtn = document.getElementById('solve-btn');
const detectedTextEl = document.getElementById('detected-text');
const errorMessageEl = document.getElementById('error-message');

// Basic OCR-like solver for simple captchas using Canvas pixel analysis
// This is a naive implementation just to demonstrate static app capability
// It assumes captchas are black text on white background, no distortion.

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image.'));
    img.src = url;
  });
}

function preprocessImage(img) {
  // Draw image on canvas and get pixel data
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function isBlackPixel(r, g, b, a) {
  // Threshold for black pixel detection
  // Consider pixel black if brightness below threshold and opaque enough
  const brightness = 0.299 * r + 0.587 * g + 0.114 * b;
  return brightness < 100 && a > 128;
}

function naiveOCR(imageData) {
  // This naive OCR tries to detect digits 0-9 by simple vertical projection
  // and counting black pixels in segments.
  // This is very limited and only works for very simple captchas.

  const { data, width, height } = imageData;

  // Convert to binary image (black/white)
  const binary = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2], a = data[idx + 3];
    binary[i] = isBlackPixel(r, g, b, a) ? 1 : 0;
  }

  // Segment image horizontally to find characters
  // We'll sum columns to find vertical whitespace

  const columnSums = new Array(width).fill(0);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      if (binary[y * width + x] === 1) columnSums[x]++;
    }
  }

  // Find character boundaries by detecting columns with zero black pixels
  const boundaries = [];
  let inChar = false;
  let start = 0;
  for (let x = 0; x < width; x++) {
    if (!inChar && columnSums[x] > 0) {
      inChar = true;
      start = x;
    } else if (inChar && columnSums[x] === 0) {
      inChar = false;
      boundaries.push([start, x - 1]);
    }
  }
  if (inChar) boundaries.push([start, width - 1]);

  // For each character segment, try to recognize digit by simple heuristics
  // This is extremely naive and only for demonstration

  function extractCharImage(startX, endX) {
    const charWidth = endX - startX + 1;
    const charData = [];
    for (let y = 0; y < height; y++) {
      for (let x = startX; x <= endX; x++) {
        charData.push(binary[y * width + x]);
      }
    }
    return { data: charData, width: charWidth, height };
  }

  function countBlackPixels(charImg) {
    return charImg.data.reduce((a, b) => a + b, 0);
  }

  // Simple digit templates by pixel count ranges (very rough)
  // These are arbitrary and for demo only
  const digitRanges = [
    [100, 300], // 1
    [350, 600], // 2
    [300, 550], // 3
    [400, 700], // 4
    [350, 650], // 5
    [400, 700], // 6
    [200, 400], // 7
    [500, 900], // 8
    [400, 700], // 9
    [300, 600]  // 0
  ];

  // We can't really distinguish well, so fallback to '?'

  const recognizedChars = boundaries.map(([startX, endX]) => {
    const charImg = extractCharImage(startX, endX);
    const blackCount = countBlackPixels(charImg);
    // Find closest digit by black pixel count
    let closestDigit = '?';
    let minDiff = Infinity;
    for (let d = 0; d <= 9; d++) {
      const [minRange, maxRange] = digitRanges[d];
      if (blackCount >= minRange && blackCount <= maxRange) {
        const diff = Math.abs(blackCount - (minRange + maxRange) / 2);
        if (diff < minDiff) {
          minDiff = diff;
          closestDigit = d.toString();
        }
      }
    }
    return closestDigit;
  });

  return recognizedChars.join('');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorMessageEl.textContent = '';
  detectedTextEl.textContent = '-';
  captchaSection.classList.add('hidden');

  const url = captchaUrlInput.value.trim();
  if (!url) {
    errorMessageEl.textContent = 'Please enter a valid URL.';
    return;
  }

  try {
    captchaImage.src = '';
    captchaImage.alt = 'Loading captcha...';
    const img = await loadImage(url);
    captchaImage.src = url;
    captchaImage.alt = 'Captcha Image';
    captchaSection.classList.remove('hidden');
  } catch (err) {
    errorMessageEl.textContent = 'Error loading image. Please check the URL and CORS policy.';
  }
});

solveBtn.addEventListener('click', () => {
  errorMessageEl.textContent = '';
  detectedTextEl.textContent = 'Processing...';

  if (!captchaImage.src) {
    errorMessageEl.textContent = 'No captcha image loaded.';
    detectedTextEl.textContent = '-';
    return;
  }

  try {
    const img = captchaImage;
    const imageData = preprocessImage(img);
    const result = naiveOCR(imageData);
    detectedTextEl.textContent = result || '(No text detected)';
  } catch (err) {
    errorMessageEl.textContent = 'Failed to process image.';
    detectedTextEl.textContent = '-';
  }
});
