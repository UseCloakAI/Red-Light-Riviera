/* LGE Depth — reversed-Z with a float depth buffer: depth precision where it's needed, so nothing far away
   z-fights and the near plane can come in close (less camera clipping into walls and people).

   Standard depth crams almost all of its precision right in front of the near plane; at 300 m a 24-bit buffer
   with near 0.2 resolves ~2.7 cm, which is where distant roofs and trims start to flicker. Reversed-Z (near
   maps to 1, far to 0) on a 32-bit float buffer spreads the float's exponent against the perspective divide:
   roughly constant relative precision all the way out. three.js r180 does the projection, clear and depth
   test (renderer option reversedDepthBuffer, needs EXT_clip_control). LGE Depth adds what it leaves out:
   - the render target's depth attachment as DEPTH_COMPONENT32F (a FloatType DepthTexture), and
   - polygonOffset flipped: with depth reversed, "toward the camera" is a positive offset. Every decal material
     written for standard depth (signs, blood, road paint) keeps working unchanged.
   Falls back to standard depth (and the caller's near plane) where the extension is missing.

   API
     const renderer = new WebGLRenderer({ ..., reversedDepthBuffer: true })
     const D = setupDepth(renderer)        // { reversed, near(standardNear), targetOptions() }
     new WebGLRenderTarget(w, h, { ...D.targetOptions(), ... })
     camera.near = D.near(0.2)             // 0.2 standard; ~0.08 with reversed-Z */
import * as THREE from "three";

export function setupDepth(renderer) {
  const reversed = !!(renderer.capabilities && renderer.capabilities.reversedDepthBuffer);
  if (reversed && !renderer.state.__lgeDepth) {
    // three applies material.polygonOffset as is; flip it for reversed depth (restored right after, so game
    // code and other renderers see the values they set)
    const st = renderer.state, set = st.setMaterial.bind(st);
    st.setMaterial = (m, cw) => {
      if (!m.polygonOffset) return set(m, cw);
      const f = m.polygonOffsetFactor, u = m.polygonOffsetUnits;
      m.polygonOffsetFactor = -f; m.polygonOffsetUnits = -u;
      try { return set(m, cw); } finally { m.polygonOffsetFactor = f; m.polygonOffsetUnits = u; }
    };
    st.__lgeDepth = true;
  }
  return {
    reversed,
    // near plane: reversed float depth affords ~2.5x closer with better precision than before
    near: (standard) => (reversed ? Math.max(0.05, standard * 0.4) : standard),
    targetOptions: () => (reversed ? { depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) } : { depthBuffer: true })
  };
}
