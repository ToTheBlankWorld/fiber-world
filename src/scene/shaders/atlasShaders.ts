export const globeVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vViewNormal;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    vViewNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const globeFragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform vec3 uTint;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vViewNormal;

  void main() {
    vec3 base = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.055, 0.063, 0.086);
    float ndv = clamp(dot(normalize(vNormalWorld), normalize(vViewDir)), 0.0, 1.0);
    float topBias = clamp(vViewNormal.y * 0.5 + 0.5, 0.0, 1.0);
    // Soft studio shading so upper/front continents keep a crisp matte slate-grey tone
    // while tapering gently darker toward the lower horizon
    float shade = mix(0.84, 1.06, clamp(ndv * 0.62 + topBias * 0.38, 0.0, 1.0));
    gl_FragColor = vec4(base * shade * uTint, 1.0);
  }
`;

export const atmosphereVertexShader = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vViewNormal;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    vViewNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const atmosphereFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uHighlightColor;
  uniform float uPower;
  uniform float uIntensity;
  uniform float uIntroAlpha;
  uniform float uTopBoost;
  uniform float uMode; // 0 = front limb edge, 1 = tight inner corona, 2 = soft outer bloom
  uniform float uShellRatio; // 1.0 / shellRadius

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vViewNormal;

  void main() {
    float ndv = dot(normalize(vNormalWorld), normalize(vViewDir));
    // Screen-space top factor: razor-sharp bright crown at top, tapering smoothly down shoulders
    float topArc = smoothstep(-0.18, 0.98, vViewNormal.y);
    float topWeight = mix(1.0, pow(topArc, 2.2) * 1.15 + 0.02, uTopBoost);
    float crownHot = pow(smoothstep(0.45, 1.0, vViewNormal.y), 2.2);

    float alpha = 0.0;
    vec3 col = uColor;

    if (uMode < 0.5) {
      // Mode 0: Razor-tight FrontSide Fresnel limb hugging ONLY the outer 2px silhouette
      float fresnel = pow(clamp(1.0 - max(0.0, ndv), 0.0, 1.0), uPower);
      col = mix(uColor, uHighlightColor, crownHot * 0.85 * fresnel);
      alpha = fresnel * uIntensity * topWeight;
    } else if (uMode < 1.5) {
      // Mode 1: Crisp bright cyan-white horizon arc hugging the sphere edge
      float limb = clamp(1.0 + ndv, 0.0, 1.0);
      float outerFade = smoothstep(0.0, 0.16, -ndv);
      float glow = pow(limb, uPower) * outerFade;
      float shoulderArc = pow(smoothstep(-0.12, 0.96, vViewNormal.y), 2.1);
      col = mix(uColor, uHighlightColor, pow(smoothstep(0.35, 1.0, vViewNormal.y), 1.8));
      alpha = glow * uIntensity * (0.04 + shoulderArc * 1.15);
    } else {
      // Mode 2: Tall sapphire atmospheric plume rising high over the top crown (12 o'clock)
      float limbNdv = -sqrt(max(0.0, 1.0 - uShellRatio * uShellRatio));
      float distOut = clamp(-ndv / max(0.001, -limbNdv), 0.0, 1.0);
      float baseFalloff = pow(distOut, uPower) * smoothstep(0.0, 0.14, distOut);
      float tallPlume = pow(distOut, 2.75) * smoothstep(0.0, 0.12, distOut);
      float wideArc = pow(smoothstep(-0.05, 0.96, vViewNormal.y), 2.4);
      float crownZenith = pow(smoothstep(0.32, 1.0, vViewNormal.y), 3.4);
      float combined = baseFalloff * wideArc * 0.65 + tallPlume * crownZenith * 1.15;
      col = mix(uColor, uHighlightColor, crownZenith * 0.52 * distOut);
      alpha = combined * uIntensity;
    }

    gl_FragColor = vec4(col, clamp(alpha * uIntroAlpha, 0.0, 1.0));
  }
`;

export const starsVertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aAlpha;
  attribute vec3 aColor;

  uniform float uPixelRatio;
  uniform float uTime;
  uniform float uReducedMotion;
  uniform float uIntroAlpha;

  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vColor = aColor;
    float twinkle = uReducedMotion > 0.5
      ? 1.0
      : 0.72 + 0.28 * sin(uTime * 1.3 + aPhase * 6.28318);
    vAlpha = aAlpha * twinkle * uIntroAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const starsFragmentShader = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = dot(d, d);
    if (r > 0.25) discard;
    float halo = smoothstep(0.25, 0.01, r);
    float core = exp(-r * 34.0);
    vec3 col = mix(vColor, vec3(1.0), core * 0.65);
    float alpha = vAlpha * clamp(halo * 0.52 + core * 0.92, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const cableVertexShader = /* glsl */ `
  attribute vec3 aPrev;
  attribute vec3 aNext;
  attribute float aSide;
  attribute float aAlong;
  attribute float aCableIndex;
  attribute float aKind; // 0 = subsea, 1 = terrestrial
  attribute float aLengthNorm; // 0..1 log-normalized lengthKm

  uniform vec2 uResolution;
  uniform float uWidthScale;
  uniform sampler2D uStateTex;
  uniform float uTexWidth;
  uniform float uHasRoute;
  uniform float uPickMode;

  varying float vSide;
  varying float vAlong;
  varying float vKind;
  varying float vLengthNorm;
  varying vec4 vState;
  varying float vCableIndex;
  varying vec3 vWorldPos;

  void main() {
    float u = (aCableIndex + 0.5) / uTexWidth;
    vec4 state = texture2D(uStateTex, vec2(u, 0.5));
    vState = state;
    vSide = aSide;
    vAlong = aAlong;
    vKind = aKind;
    vLengthNorm = aLengthNorm;
    vCableIndex = aCableIndex;
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;

    vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vec4 clipPrev = projectionMatrix * modelViewMatrix * vec4(aPrev, 1.0);
    vec4 clipNext = projectionMatrix * modelViewMatrix * vec4(aNext, 1.0);

    vec2 ndcPos = clipPos.xy / max(0.0001, clipPos.w);
    vec2 ndcPrev = clipPrev.xy / max(0.0001, clipPrev.w);
    vec2 ndcNext = clipNext.xy / max(0.0001, clipNext.w);

    vec2 screenPrev = ndcPrev * uResolution * 0.5;
    vec2 screenNext = ndcNext * uResolution * 0.5;

    vec2 dir = screenNext - screenPrev;
    float len = length(dir);
    dir = len > 0.001 ? dir / len : vec2(1.0, 0.0);
    vec2 normal2D = vec2(-dir.y, dir.x);

    float severed = state.r;
    float highlight = state.g;
    float inRoute = state.b;

    float basePx = aKind > 0.5 ? 0.64 : mix(0.68, 0.88, aLengthNorm);
    if (inRoute > 0.5) basePx = 0.88;
    if (severed > 0.5) basePx = 1.25;
    if (highlight > 0.75) basePx = 1.75;
    else if (highlight > 0.25) basePx = 1.3;
    if (uPickMode > 0.5) basePx = max(basePx, 7.0);

    float halfWidthPx = basePx * uWidthScale;
    vec2 offsetNdc = (normal2D * aSide * halfWidthPx) / (uResolution * 0.5);
    clipPos.xy += offsetNdc * clipPos.w;
    gl_Position = clipPos;
  }
`;

export const cableFragmentShader = /* glsl */ `
  uniform float uHasRoute;
  uniform float uPickMode;
  uniform float uIntroProgress;
  uniform float uReducedMotion;
  uniform float uTime;
  uniform vec3 uOriginPos;
  uniform float uGlowPass;

  varying float vSide;
  varying float vAlong;
  varying float vKind;
  varying float vLengthNorm;
  varying vec4 vState;
  varying float vCableIndex;
  varying vec3 vWorldPos;

  void main() {
    if (uPickMode > 0.5) {
      float id = vCableIndex + 1.0;
      float r = mod(id, 256.0) / 255.0;
      float g = mod(floor(id / 256.0), 256.0) / 255.0;
      float b = floor(id / 65536.0) / 255.0;
      gl_FragColor = vec4(r, g, b, 1.0);
      return;
    }

    float severed = vState.r;
    float highlight = vState.g;
    float inRoute = vState.b;
    float layerVis = vState.a;

    float distFromCenter = abs(vSide);
    float aaEdge = uGlowPass > 0.5
      ? smoothstep(1.0, 0.0, distFromCenter)
      : smoothstep(1.0, 0.12, distFromCenter);

    vec3 baseBlue = vec3(0.235, 0.585, 1.0);    // rich electric blue
    vec3 brightBlue = vec3(0.455, 0.808, 1.0);  // #74CEFF
    vec3 faultRed = vec3(1.0, 0.259, 0.376);    // #FF4260

    // Length-weighted optical intensity: long transoceanic trunks glow brighter than short spurs
    vec3 col = mix(baseBlue, brightBlue, vKind > 0.5 ? 0.05 : vLengthNorm * 0.26);
    float subseaAlpha = mix(0.37, 0.63, vLengthNorm);
    float alpha = vKind > 0.5 ? 0.28 : subseaAlpha;

    if (uHasRoute > 0.5 && inRoute < 0.5 && severed < 0.5 && highlight < 0.25) {
      alpha *= 0.88;
    }

    alpha *= layerVis;

    if (inRoute > 0.5) {
      col = mix(baseBlue, brightBlue, smoothstep(0.6, 0.0, distFromCenter) * 0.5);
      alpha = 0.62;
    }

    if (highlight > 0.75) {
      float coreHot = smoothstep(0.65, 0.0, distFromCenter);
      col = mix(brightBlue, vec3(1.0), 0.75 + coreHot * 0.25);
      alpha = 1.0;
    } else if (highlight > 0.25) {
      col = faultRed;
      alpha = 0.92;
    }

    if (severed > 0.5) {
      float pulse = uReducedMotion > 0.5 ? 0.85 : 0.7 + 0.3 * sin(uTime * 3.8 + vAlong * 10.0);
      col = faultRed;
      alpha = 0.95 * pulse;
    }

    // Radial opening ignition wave sweeping outward from Origin hub across the globe
    if (uIntroProgress < 0.999 && uReducedMotion < 0.5) {
      float sphereDist = distance(normalize(vWorldPos), normalize(uOriginPos)) * 0.5; // 0..1 across Earth
      float waveFront = uIntroProgress * 1.18;
      float reveal = smoothstep(sphereDist - 0.06, sphereDist + 0.02, waveFront);
      float brightBand = exp(-pow((waveFront - sphereDist) * 16.0, 2.0));
      col = mix(col, vec3(0.88, 0.96, 1.0), brightBand * 0.9);
      alpha = (alpha + brightBand * 0.55) * reveal;
    }

    // Subtle ambient drifting optical packets on background subsea cables
    if (vKind < 0.5 && inRoute < 0.5 && severed < 0.5 && highlight < 0.25 && layerVis > 0.3 && uGlowPass < 0.5 && uIntroProgress > 0.95 && uReducedMotion < 0.5) {
      float h1 = fract(sin(vCableIndex * 12.9898 + 4.1414) * 43758.5453);
      float h2 = fract(sin(vCableIndex * 78.233 + 1.732) * 29432.1234);
      if (h1 > 0.45) {
        float speed = 0.08 + h2 * 0.07;
        float cyclePos = fract(uTime * speed + h1 * 13.7);
        float d = cyclePos - vAlong;
        // Asymmetrical comet: sharp bright head + smooth fading tail
        if (d >= 0.0 && d < 0.055) {
          float tail = pow(1.0 - d / 0.055, 2.2);
          float head = exp(-d * 140.0);
          col = mix(col, vec3(0.92, 0.97, 1.0), clamp(tail * 0.65 + head * 0.35, 0.0, 1.0));
          alpha = clamp(alpha + tail * 0.42 + head * 0.25, 0.0, 1.0);
        }
      }
    }

    if (uGlowPass > 0.5) {
      float lenGlow = vKind > 0.5 ? 0.02 : mix(0.03, 0.09, vLengthNorm);
      alpha *= highlight > 0.75 ? 0.42 : (severed > 0.5 ? 0.22 : lenGlow);
    }

    float finalAlpha = alpha * aaEdge;
    if (finalAlpha < 0.01) discard;
    gl_FragColor = vec4(col, finalAlpha);
  }
`;

export const routeVertexShader = /* glsl */ `
  attribute vec3 aPrev;
  attribute vec3 aNext;
  attribute float aSide;
  attribute float aAlong;

  uniform vec2 uResolution;
  uniform float uWidthPx;

  varying float vSide;
  varying float vAlong;

  void main() {
    vSide = aSide;
    vAlong = aAlong;

    vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vec4 clipPrev = projectionMatrix * modelViewMatrix * vec4(aPrev, 1.0);
    vec4 clipNext = projectionMatrix * modelViewMatrix * vec4(aNext, 1.0);

    vec2 ndcPos = clipPos.xy / max(0.0001, clipPos.w);
    vec2 ndcPrev = clipPrev.xy / max(0.0001, clipPrev.w);
    vec2 ndcNext = clipNext.xy / max(0.0001, clipNext.w);

    vec2 screenPrev = ndcPrev * uResolution * 0.5;
    vec2 screenNext = ndcNext * uResolution * 0.5;
    vec2 dir = screenNext - screenPrev;
    float len = length(dir);
    dir = len > 0.001 ? dir / len : vec2(1.0, 0.0);
    vec2 normal2D = vec2(-dir.y, dir.x);

    vec2 offsetNdc = (normal2D * aSide * uWidthPx) / (uResolution * 0.5);
    clipPos.xy += offsetNdc * clipPos.w;
    gl_Position = clipPos;
  }
`;

export const routeFragmentShader = /* glsl */ `
  uniform float uOpacity;
  varying float vSide;
  varying float vAlong;

  void main() {
    float d = abs(vSide);
    float core = smoothstep(0.42, 0.0, d);
    float halo = smoothstep(1.0, 0.12, d);
    vec3 deepBlue = vec3(0.235, 0.576, 1.0);   // #3C93FF
    vec3 brightBlue = vec3(0.455, 0.808, 1.0); // #74CEFF
    vec3 col = mix(deepBlue, brightBlue, core * 0.85);
    float alpha = (halo * 0.65 + core * 0.35) * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const stationVertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aKind; // 0 = station, 1 = hub
  attribute float aState; // 0 = normal, 1 = severed/isolated, 2 = active endpoint

  uniform float uPixelRatio;
  uniform float uPickMode;
  uniform float uIntroAlpha;
  attribute float aIndex;

  varying float vAlpha;
  varying float vKind;
  varying float vState;
  varying float vIndex;

  void main() {
    vAlpha = aAlpha * uIntroAlpha;
    vKind = aKind;
    vState = aState;
    vIndex = aIndex;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float endpointScale = aState > 1.5 ? 1.45 : 1.0;
    float pickBoost = uPickMode > 0.5 ? (aKind > 0.5 ? 18.0 : 10.0) : 0.0;
    gl_PointSize = max(aSize * endpointScale * uPixelRatio, pickBoost * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const stationFragmentShader = /* glsl */ `
  uniform float uPickMode;

  varying float vAlpha;
  varying float vKind;
  varying float vState;
  varying float vIndex;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float r = length(uv) * 2.0;
    if (r > 1.0) discard;

    if (uPickMode > 0.5) {
      float id = vIndex + 10000.0;
      float red = mod(id, 256.0) / 255.0;
      float green = mod(floor(id / 256.0), 256.0) / 255.0;
      float blue = floor(id / 65536.0) / 255.0;
      gl_FragColor = vec4(red, green, blue, 1.0);
      return;
    }

    vec3 glowBlue = vec3(0.32, 0.72, 1.0);
    vec3 coreIce = vec3(0.88, 0.96, 1.0);
    vec3 faultRed = vec3(1.0, 0.259, 0.376);

    float core = exp(-r * r * 18.0);
    float halo = pow(max(0.0, 1.0 - r), 2.2) * 0.58;

    vec3 baseCol = mix(glowBlue, coreIce, core);
    if (vState > 0.5 && vState < 1.5) {
      baseCol = mix(faultRed, vec3(1.0), core * 0.45);
    } else if (vState > 1.5) {
      baseCol = mix(vec3(0.45, 0.82, 1.0), vec3(1.0), core * 0.95);
    }

    float intensity = (vKind > 0.5 ? (core * 0.95 + halo * 0.85) : (core * 0.88 + halo * 0.72));
    gl_FragColor = vec4(baseCol, clamp(intensity * vAlpha, 0.0, 1.0));
  }
`;
