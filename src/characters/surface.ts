import { Color, DoubleSide, MeshStandardMaterial, Vector2, Vector3, type Material } from 'three'

/**
 * What people are made of.
 *
 * Models carry shape and colour. The fine detail is worked out here from where
 * each point sits on the resting body, so it is as sharp as the screen allows
 * and nothing has to be downloaded: pores and stubble, the iris of an eye,
 * single strands in a lock of hair, the weave and creases of cloth.
 */

export interface FaceState {
  /** 0 open, 1 shut. */
  readonly blink: { value: number }
  /** Where the eyes point, from straight ahead. Radians to their left, and up. */
  readonly gaze: { value: Vector2 }
}

export const faceState = (): FaceState => ({ blink: { value: 0 }, gaze: { value: new Vector2() } })

interface Extras {
  readonly surface?: 'skin' | 'eyes' | 'hair' | 'cloth' | 'leather'
  /** Centre of the left eye in the resting model. */
  readonly eye?: readonly [number, number, number]
  /** Angle the upper lid turns through to shut. */
  readonly shut?: number
  readonly iris?: number
  readonly radius?: number
  /** Threads to the metre, height of the creases, fuzz. */
  readonly cloth?: readonly [number, number, number]
  /** 0 plain weave, 1 twill, 2 wool. */
  readonly weave?: number
  readonly gloss?: number
  /** Three rows of checks round a cap: height of the band, and the middle of the head. */
  readonly check?: readonly [number, number]
}

const NOISE = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float grain(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
/** Lean the normal by a height that is known here and one pixel across and up. */
vec3 raised(vec3 n, float here, float across, float up, float face) {
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, n);
  vec3 r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  vec3 slope = sign(det) * ((across - here) * r1 + (up - here) * r2);
  return normalize(abs(det) * n - slope);
}
`

const SKIN_LIGHT = /* glsl */ `
void RE_Direct_Skin(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float facing = saturate(dot(geometryNormal, directLight.direction));
  vec3 irradiance = facing * directLight.color;
  PhysicalMaterial oil = material;
  oil.roughness = max(0.2, material.roughness * 0.62);
  reflectedLight.directSpecular += irradiance * (0.75 * BRDF_GGX_Multiscatter(directLight.direction, geometryViewDir, geometryNormal, material) + 0.25 * BRDF_GGX_Multiscatter(directLight.direction, geometryViewDir, geometryNormal, oil));
  // Light goes in and comes out redder: the edge of a shadow on skin is warm.
  vec3 soft = pow(vec3(facing), vec3(0.72, 0.96, 1.06));
  float down = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 4.0);
  reflectedLight.directDiffuse += (soft + facing * down * 0.35) * directLight.color * BRDF_Lambert(material.diffuseContribution);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`

const HAIR_LIGHT = /* glsl */ `
void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float facing = saturate(dot(geometryNormal, directLight.direction));
  float wrapped = saturate((dot(geometryNormal, directLight.direction) + 0.25) / 1.25);
  reflectedLight.directDiffuse += wrapped * directLight.color * BRDF_Lambert(material.diffuseContribution);
  // Two streaks across the strands: one off the outside, one through the hair and coloured by it.
  vec3 along = normalize(vFlow + geometryNormal * (vMask.z - 0.5) * 0.35);
  vec3 halfway = normalize(directLight.direction + geometryViewDir);
  float a = dot(normalize(along - geometryNormal * 0.1), halfway);
  float b = dot(normalize(along + geometryNormal * 0.16), halfway);
  float first = pow(max(0.0, 1.0 - a * a), 70.0) * 0.055;
  float second = pow(max(0.0, 1.0 - b * b), 16.0);
  reflectedLight.directSpecular += facing * directLight.color * uGloss * (vec3(first) + second * material.diffuseContribution * 0.4);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`

const CLOTH_LIGHT = /* glsl */ `
void RE_Direct_Cloth(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float facing = saturate(dot(geometryNormal, directLight.direction));
  float fuzz = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0) * uCloth.z;
  vec3 lit = facing * directLight.color;
  reflectedLight.directSpecular += lit * 0.6 * BRDF_GGX_Multiscatter(directLight.direction, geometryViewDir, geometryNormal, material);
  reflectedLight.directDiffuse += lit * (BRDF_Lambert(material.diffuseContribution) * (1.0 + fuzz) + fuzz * 0.012);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Cloth
`

const PARTS = {
  skin: {
    pars: /* glsl */ `
float skinHeight(vec3 p, float near) {
  // Turned off the grid, or the grid shows.
  vec3 q = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6) * p;
  float pores = grain(q * 1050.0) * 0.6 + grain(p.yzx * 1500.0 + 7.0) * 0.4;
  float h = -0.00009 * smoothstep(0.5, 0.85, pores) + 0.00005 * grain(q * 560.0);
  // Fine lines run mostly across.
  h += 0.00006 * grain(q * 90.0 + p * vec3(190.0, 480.0, 190.0));
  return h * near + 0.0001 * vMask.y * grain(q * 900.0) * near;
}`,
    light: SKIN_LIGHT,
    color: /* glsl */ `
  float pixel = length(fwidth(vRest));
  float near = 1.0 - smoothstep(0.0005, 0.0018, pixel);
  // Stubble: dots up close, a shadow from further off.
  float dots = smoothstep(0.58, 0.74, grain(mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6) * vRest * 1150.0));
  diffuseColor.rgb *= 1.0 - vMask.y * near * (dots * 0.55 - 0.1);
  diffuseColor.rgb *= 1.0 + near * 0.07 * (grain(vRest * 700.0) - 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 0.86, 0.82), vMask.w * 0.5);`,
    rough: /* glsl */ `
  roughnessFactor = clamp(roughnessFactor - vMask.x * 0.3 + vMask.y * 0.1 + 0.12 * (grain(vRest * 260.0) - 0.5), 0.2, 1.0);`,
    normal: /* glsl */ `
  if (near > 0.0) normal = raised(normal, skinHeight(vRest, near), skinHeight(vRest + dFdx(vRest), near), skinHeight(vRest + dFdy(vRest), near), faceDirection);`,
    end: /* glsl */ `
  // Skin glows a little from within in a dim room. Without it faces go grey.
  outgoingLight += reflectedLight.indirectDiffuse * vec3(0.75, 0.5, 0.4);`,
  },
  eyes: {
    pars: '',
    light: '',
    color: /* glsl */ `
  vec3 onEye = vRest - vec3(sign(vRest.x) * uEye.x, uEye.yz);
  vec3 look = normalize(onEye);
  look.xz = mat2(cos(uGaze.x), sin(uGaze.x), -sin(uGaze.x), cos(uGaze.x)) * look.xz;
  look.yz = mat2(cos(uGaze.y), sin(uGaze.y), -sin(uGaze.y), cos(uGaze.y)) * look.yz;
  float off = length(look.xy);
  float turn = atan(look.y, look.x);
  const float IRIS = 0.475;
  float soft = max(0.03, fwidth(off) * 1.2);
  float fibres = grain(vec3(cos(turn) * 9.0, sin(turn) * 9.0, off * 5.0)) * 0.6 + grain(vec3(cos(turn) * 26.0, sin(turn) * 26.0, off * 9.0)) * 0.4;
  vec3 iris = uIris * mix(0.45, 1.65, fibres);
  iris = mix(iris, uIris * vec3(1.9, 1.5, 1.0) + 0.01, 0.4 * (1.0 - smoothstep(0.17, 0.3, off)));
  iris *= 1.0 - 0.85 * smoothstep(IRIS * 0.74, IRIS, off);
  // Light through the clear front gathers on the far side.
  iris *= 0.75 + 0.75 * smoothstep(0.25, -0.4, look.y);
  float hole = 1.0 - smoothstep(0.165 - soft * 0.5, 0.165 + soft * 0.5, off);
  iris = mix(iris, vec3(0.002), hole);
  float corner = smoothstep(0.42, 0.95, abs(look.x));
  float veins = smoothstep(0.6, 0.78, grain(vec3(look.xy * vec2(9.0, 34.0) + grain(look * 12.0) * 4.0, 2.0)));
  vec3 white = mix(vec3(0.62, 0.575, 0.53), vec3(0.5, 0.29, 0.24), corner * 0.55 + veins * corner * 0.3);
  diffuseColor.rgb = mix(iris, white, smoothstep(IRIS - soft, IRIS + soft * 0.6, off));
  // The lids and lashes shade it.
  float lidded = onEye.y / uOpen;
  diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.2, 1.05, lidded) - 0.25 * smoothstep(-0.4, -1.1, lidded);`,
    rough: '',
    normal: '',
    end: /* glsl */ `
  // A window, always there, as bright as the light on the eye.
  vec3 shine = normalize(normalize(vViewPosition) + vec3(-0.32, 0.42, 0.75));
  float glint = smoothstep(0.9915, 0.9945, dot(normal, shine));
  outgoingLight += glint * (0.1 + 2.2 * dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.4)) / max(0.08, dot(diffuseColor.rgb, vec3(0.4)))) * 0.35;`,
  },
  hair: {
    pars: '',
    light: HAIR_LIGHT,
    color: /* glsl */ `
  // Each ribbon is a few strands, which part and run out at different lengths.
  float strand = vMask.x * 5.0;
  float which = floor(strand) + floor(vMask.z * 255.0 + 0.5) * 7.0;
  float own = hash31(vec3(which, which * 0.37, 3.0));
  float fine = 1.0 - smoothstep(0.35, 0.9, fwidth(strand));
  if (vMask.w > 0.5) {
    if (vMask.y > 0.5 + 0.5 * own || vMask.y < 0.13 * own * fine) discard;
    float gap = abs(fract(strand) - 0.5);
    if (fine > 0.2 && gap > mix(0.52, 0.2, smoothstep(0.25, 1.0, vMask.y))) discard;
    diffuseColor.rgb *= mix(1.0, (0.72 + 0.56 * own) * (1.12 - 0.9 * gap * gap), fine);
  } else {
    // The mass underneath: strands drawn along the way it is combed.
    vec3 comb = normalize(vRestFlow);
    vec3 lie = vRest - comb * dot(vRest, comb);
    float seen = 1.0 - smoothstep(0.0004, 0.0016, length(fwidth(vRest)));
    diffuseColor.rgb *= 0.92 + (0.9 * seen * (grain(lie * 1100.0) - 0.5) + 0.7 * (grain(lie * 380.0) - 0.5));
  }`,
    rough: '',
    normal: /* glsl */ `
  if (vMask.w > 0.5) {
    vec3 across = normalize(cross(normal, vFlow));
    normal = normalize(normal * faceDirection + across * ((vMask.x - 0.5) * mix(0.3, 0.9, fine) + (fract(strand) - 0.5) * 0.7 * fine));
  }`,
    end: 'outgoingLight += reflectedLight.indirectDiffuse * 0.35;',
  },
  cloth: {
    pars: /* glsl */ `
float clothHeight(vec3 p, float close, float mid) {
  float h = 0.0;
  if (close > 0.0) {
    vec3 t = p * uCloth.x * 6.2832;
    float weave = WEAVE == 1 ? sin(t.x + t.y + t.z) : WEAVE == 2 ? grain(p * uCloth.x) * 2.0 - 1.0 : sin(t.x + t.z) * sin(t.y);
    h += weave * 0.1 / uCloth.x * close;
  }
  // Folds: long, soft and slanting, steeper on one side than the other.
  vec3 q = mat3(0.8, 0.36, 0.48, -0.6, 0.48, 0.64, 0.0, -0.8, 0.6) * p;
  q += 0.045 * (vec3(grain(p * 9.0), grain(p.yzx * 9.0 + 5.0), grain(p.zxy * 9.0 + 9.0)) - 0.5);
  float a = grain(vec3(q.x * 9.0, q.y * 24.0, q.z * 9.0));
  float b = grain(vec3(q.x * 22.0 + 3.0, q.y * 50.0, q.z * 24.0));
  h += uCloth.y * (2.2 * smoothstep(0.3, 0.8, a) + 0.7 * smoothstep(0.35, 0.75, b) * mid);
  return h;
}`,
    light: CLOTH_LIGHT,
    color: /* glsl */ `
  float pixel = length(fwidth(vRest));
  float close = 1.0 - smoothstep(0.12, 0.42, pixel * uCloth.x);
  float mid = 1.0 - smoothstep(0.002, 0.008, pixel);
  diffuseColor.rgb *= 1.0 + 0.1 * close * (grain(vRest * uCloth.x * 1.7) - 0.5) + 0.05 * (grain(vRest * 24.0) - 0.5);
  if (uCheck.x > 0.0) {
    vec2 square = vec2(atan(vRest.x, vRest.z - uCheck.y + 0.012) * 6.3662, (vRest.y - uCheck.x - (vRest.z - uCheck.y) * 0.1 + 0.015) / 0.0127);
    vec2 edge = max(fwidth(square), 0.02);
    vec2 wave = clamp((abs(fract(square * 0.5) - 0.5) - 0.25) * 2.0 / edge, -0.5, 0.5);
    diffuseColor.rgb *= mix(vec3(0.011, 0.024, 0.095), vec3(0.74, 0.77, 0.79), 0.5 + 2.0 * wave.x * wave.y);
  }`,
    rough: '',
    normal: /* glsl */ `
  normal = raised(normal, clothHeight(vRest, close, mid), clothHeight(vRest + dFdx(vRest), close, mid), clothHeight(vRest + dFdy(vRest), close, mid), faceDirection);`,
    end: '',
  },
  leather: {
    pars: /* glsl */ `
float hideHeight(vec3 p, float close) {
  float crease = abs(grain(vec3(p.x * 30.0, p.y * 70.0, p.z * 95.0)) - 0.5) * 2.0;
  return 0.00012 * grain(p * 900.0) * close - 0.00012 * (1.0 - smoothstep(0.0, 0.3, crease));
}`,
    light: '',
    color: /* glsl */ `
  float close = 1.0 - smoothstep(0.0005, 0.002, length(fwidth(vRest)));`,
    rough: /* glsl */ `
  roughnessFactor = clamp(roughnessFactor + 0.1 * (grain(vRest * 38.0) - 0.3), 0.12, 1.0);`,
    normal: /* glsl */ `
  normal = raised(normal, hideHeight(vRest, close), hideHeight(vRest + dFdx(vRest), close), hideHeight(vRest + dFdy(vRest), close), faceDirection);`,
    end: '',
  },
} as const

/** Give a loaded material its surface. `face` drives the lids and eyes of one person. */
export function dress(material: Material, face: FaceState): Material {
  const extras = material.userData as Extras
  const kind = extras.surface
  if (kind === undefined || !(material instanceof MeshStandardMaterial)) return material
  const own = material.clone()
  const part = PARTS[kind]
  const eye = new Vector3(...(extras.eye ?? [0, 0, 0]))
  const uniforms = {
    uEye: { value: eye },
    uBlink: face.blink,
    uGaze: face.gaze,
    uShut: { value: extras.shut ?? 0 },
    uOpen: { value: extras.radius ?? 0.005 },
    uIris: { value: new Color(extras.iris ?? 0x4a3a2a) },
    uCloth: { value: new Vector3(...(extras.cloth ?? [900, 0.001, 0.2])) },
    uCheck: { value: new Vector2(...(extras.check ?? [0, 0])) },
    uGloss: { value: extras.gloss ?? 1 },
  }
  const masked = kind === 'skin' || kind === 'hair'
  if (kind === 'hair') own.side = DoubleSide
  own.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    const varyings = `varying vec3 vRest;\n${masked ? 'varying vec4 vMask;\n' : ''}${kind === 'hair' ? 'varying vec3 vFlow;\nvarying vec3 vRestFlow;\n' : ''}`
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${varyings}${masked ? 'attribute vec4 _mask;\n' : ''}${kind === 'hair' ? 'attribute vec4 _flow;\n' : ''}uniform vec3 uEye;\nuniform float uBlink;\nuniform float uShut;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRest = position;
        ${masked ? 'vMask = _mask;' : ''}
        ${
          kind === 'skin'
            ? `if (uBlink > 0.0 && _mask.z > 0.0) {
                vec3 middle = vec3(sign(position.x) * uEye.x, uEye.yz);
                float a = uBlink * uShut * _mask.z;
                vec3 arm = transformed - middle;
                transformed = middle + vec3(arm.x, arm.y * cos(a) - arm.z * sin(a), arm.y * sin(a) + arm.z * cos(a));
              }`
            : ''
        }
        ${kind === 'hair' ? 'vRestFlow = _flow.xyz; vFlow = normalize(normalMatrix * mat3(skinMatrix) * _flow.xyz);' : ''}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n#define WEAVE ${String(extras.weave ?? 0)}\n${varyings}uniform vec3 uEye;\nuniform vec2 uGaze;\nuniform vec3 uIris;\nuniform float uOpen;\nuniform vec3 uCloth;\nuniform float uGloss;\nuniform vec2 uCheck;\n${NOISE}\n${part.pars}`,
      )
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${part.light}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${part.color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${part.rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${part.normal}`)
      .replace('#include <opaque_fragment>', `${part.end}\n#include <opaque_fragment>`)
  }
  own.customProgramCacheKey = () => `person-${kind}-${String(extras.weave ?? 0)}`
  return own
}
