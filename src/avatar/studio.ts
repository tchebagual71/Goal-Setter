/**
 * Lighting for previews and thumbnails: the world's own noon light, so skin, hair and cloth show the same colours in
 * the wardrobe as on the island. Use with a renderer without tone mapping (`<Canvas flat>`). OWNER: avatar.
 */
import * as THREE from 'three';
import { lightingAt } from '../world';

export const STUDIO = lightingAt(12);
/** From the front, above and to one side: the face is lit, with a soft step of shade across the cheek. */
export const STUDIO_SUN: [number, number, number] = [2, 4.6, 5];

export function studioLights(): THREE.Light[] {
  const sun = new THREE.DirectionalLight(STUDIO.sunColor, STUDIO.sunIntensity);
  sun.position.set(...STUDIO_SUN);
  return [new THREE.HemisphereLight(STUDIO.hemiSky, STUDIO.hemiGround, STUDIO.hemiIntensity), sun];
}
