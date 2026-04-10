export const oceanVertexShader = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  // Simple hash for breaking regularity
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vUv = uv * 60.0;
    vec3 pos = position;

    // Layered waves with irrational-ish frequency ratios to avoid repetition
    float t = uTime;
    float wave1 = sin(pos.x * 0.73 + t * 0.53 + pos.y * 0.37) * cos(pos.y * 0.61 + t * 0.41) * 0.07;
    float wave2 = sin(pos.x * 1.37 - t * 0.71 + pos.y * 0.83) * 0.035;
    float wave3 = cos(pos.x * 2.13 + pos.y * 1.79 + t * 0.97) * 0.018;
    float wave4 = sin(pos.x * 0.31 + pos.y * 0.47 + t * 0.29) * 0.05;
    float wave5 = cos(pos.x * 3.71 - pos.y * 2.93 + t * 1.53) * 0.008;

    // Add spatial jitter so nearby vertices don't peak together
    float jitter = hash(floor(pos.xy * 2.0)) * 0.01;
    pos.z += wave1 + wave2 + wave3 + wave4 + wave5 + jitter;

    vNormal = normalize(normalMatrix * normal);
    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const oceanFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform sampler2D uNormalMap;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;

  void main() {
    // Three normal map layers at different scales and angles to kill tiling
    float t = uTime;
    vec2 uv1 = vUv + vec2(t * 0.019, t * 0.013);
    vec2 uv2 = vUv * 0.67 + vec2(-t * 0.013, t * 0.009);
    // Third layer: rotated 37 degrees to break grid alignment
    float c = cos(0.645);
    float s = sin(0.645);
    vec2 uv3 = mat2(c, -s, s, c) * (vUv * 0.43) + vec2(t * 0.007, -t * 0.011);

    vec3 n1 = texture2D(uNormalMap, uv1).rgb * 2.0 - 1.0;
    vec3 n2 = texture2D(uNormalMap, uv2).rgb * 2.0 - 1.0;
    vec3 n3 = texture2D(uNormalMap, uv3).rgb * 2.0 - 1.0;
    vec3 blendedNormal = normalize(n1 + n2 * 0.7 + n3 * 0.5);

    // View direction and Fresnel
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, vec3(blendedNormal.x * 0.3, 1.0, blendedNormal.y * 0.3)), 0.0), 3.0);
    fresnel = clamp(fresnel, 0.05, 0.95);

    // Deep water color + sky reflection color
    vec3 deepColor = vec3(0.0, 0.06, 0.12);
    vec3 shallowColor = vec3(0.0, 0.15, 0.2);
    vec3 skyColor = vec3(0.53, 0.81, 0.92);

    // Mix deep/shallow based on view angle, then blend with sky via Fresnel
    vec3 waterBase = mix(shallowColor, deepColor, fresnel * 0.5);
    vec3 color = mix(waterBase, skyColor * 0.6, fresnel);

    // Sun specular — use perturbed normal for glints
    vec3 perturbedNormal = normalize(vec3(blendedNormal.x * 0.12, 1.0, blendedNormal.y * 0.12));
    vec3 halfDir = normalize(uSunDir + viewDir);
    float spec = pow(max(dot(perturbedNormal, halfDir), 0.0), 350.0);
    color += vec3(1.0, 0.97, 0.9) * spec * 1.2;

    // Softer secondary specular for broader shimmer
    float specBroad = pow(max(dot(perturbedNormal, halfDir), 0.0), 32.0);
    color += vec3(0.7, 0.8, 0.85) * specBroad * 0.08;

    // Foam — very subtle, only on the sharpest wave crests
    float normalStrength = length(n1.xy - n2.xy * 0.7);
    float foamMask = smoothstep(1.3, 1.7, normalStrength);
    // Modulate with third normal layer to break pattern
    foamMask *= (0.6 + n3.x * 0.4);
    vec3 foamColor = vec3(0.8, 0.88, 0.92);
    color = mix(color, foamColor, clamp(foamMask * 0.12, 0.0, 0.08));

    // Distance fade to fog
    float dist = length(vWorldPos.xz - cameraPosition.xz);
    float fogFactor = smoothstep(200.0, 1000.0, dist);
    vec3 fogColor = vec3(0.53, 0.81, 0.92);
    color = mix(color, fogColor, fogFactor);

    gl_FragColor = vec4(color, 1.0);
  }
`;
