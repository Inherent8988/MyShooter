import * as THREE from 'three';
import { rand } from './utils.js?v=7';

// Процедурные текстуры карты (рисуются на canvas, файлов не нужно)
const baseTex = {};
function makeTex(type) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const base = { concrete: '#a8a7a2', metal: '#9ca2a8', ground: '#77765c', asphalt: '#47474b', wood: '#7b5a3a' }[type] || '#999';
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 20000; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${rand(0.02, 0.09)})`;
    g.fillRect(Math.random() * S, Math.random() * S, rand(1, 2.5), rand(1, 2.5));
  }
  if (type === 'metal') { g.fillStyle = 'rgba(0,0,0,0.18)'; for (let x = 0; x < S; x += 32) g.fillRect(x, 0, 5, S); }
  if (type === 'concrete') { g.strokeStyle = 'rgba(0,0,0,0.15)'; g.lineWidth = 4; g.strokeRect(2, 2, S - 4, S - 4); }
  if (type === 'ground') {
    for (let i = 0; i < 2000; i++) {
      g.fillStyle = `rgba(${rand(40, 90) | 0},${rand(80, 120) | 0},${rand(30, 60) | 0},0.12)`;
      g.fillRect(Math.random() * S, Math.random() * S, rand(6, 22), rand(6, 22));
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function texRepeat(type, rx, ry) {
  if (!baseTex[type]) baseTex[type] = makeTex(type);
  const t = baseTex[type].clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

export function signTexture(line1, line2) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1b2230'; g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#ff4d3d'; g.lineWidth = 10; g.strokeRect(10, 10, 1004, 236);
  g.fillStyle = '#fff'; g.textAlign = 'center';
  g.font = 'bold 110px Arial'; g.fillText(line1, 512, 120);
  g.fillStyle = '#ffd34d'; g.font = 'bold 60px Arial'; g.fillText(line2, 512, 205);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
