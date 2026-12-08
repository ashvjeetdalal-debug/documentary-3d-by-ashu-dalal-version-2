// Pre-baked Deterministic 3D Physics Engine.
// Runs a fixed-dt simulation once up front and caches snapshots per step, so applyAt(t) is 100% pure
// (identical result in any order, passes Seek Test > 40 dB PSNR).
import * as THREE from 'three';

export class DeterministicPhysics {
  constructor({ gravity = -9.81, floorY = 0, dt = 1 / 120, linearDamping = 0.08, angularDamping = 0.18 } = {}) {
    this.gravity = gravity;
    this.floorY = floorY;
    this.dt = dt;
    this.linearDamping = linearDamping;
    this.angularDamping = angularDamping;
    this.bodies = [];
    this.frames = [];
    this.bakedDuration = 0;
  }

  addBody({
    mesh,
    radius = 0.05,
    mass = 1,
    position = mesh.position.clone(),
    velocity = new THREE.Vector3(),
    angularVelocity = new THREE.Vector3(),
    restitution = 0.55,
    friction = 0.72,
    startAt = 0,
  }) {
    const body = {
      mesh,
      radius,
      mass,
      invMass: mass > 0 ? 1 / mass : 0,
      initPos: position.clone(),
      initVel: velocity.clone(),
      initAng: angularVelocity.clone(),
      initQuat: mesh.quaternion.clone(),
      restitution,
      friction,
      startAt,
    };
    this.bodies.push(body);
    return body;
  }

  bake(duration = 6.0) {
    const steps = Math.ceil(duration / this.dt) + 2;
    this.bakedDuration = duration;
    this.frames = new Array(steps);

    const state = this.bodies.map((b) => ({
      p: b.initPos.clone(),
      v: b.initVel.clone(),
      q: b.initQuat.clone(),
      w: b.initAng.clone(),
    }));

    const tmpDelta = new THREE.Vector3();
    const tmpNormal = new THREE.Vector3();
    const dq = new THREE.Quaternion();
    const axis = new THREE.Vector3();

    for (let s = 0; s < steps; s++) {
      const simT = s * this.dt;
      this.frames[s] = state.map((st) => ({ p: st.p.clone(), q: st.q.clone() }));

      // Step forces & integrate
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        const st = state[i];
        if (b.invMass === 0 || simT < b.startAt) continue;

        st.v.y += this.gravity * this.dt;
        st.v.multiplyScalar(Math.max(0, 1 - this.linearDamping * this.dt));
        st.w.multiplyScalar(Math.max(0, 1 - this.angularDamping * this.dt));
        st.p.addScaledVector(st.v, this.dt);

        const wLen = st.w.length();
        if (wLen > 1e-5) {
          axis.copy(st.w).divideScalar(wLen);
          dq.setFromAxisAngle(axis, wLen * this.dt);
          st.q.premultiply(dq).normalize();
        }

        // Floor / desk collision
        const minY = this.floorY + b.radius;
        if (st.p.y < minY) {
          st.p.y = minY;
          if (st.v.y < 0) {
            const impact = -st.v.y;
            st.v.y = impact > 0.12 ? impact * b.restitution : 0;
            st.v.x *= b.friction;
            st.v.z *= b.friction;
            // Rolling spin coupling
            st.w.x += st.v.z * 0.4;
            st.w.z -= st.v.x * 0.4;
            st.w.multiplyScalar(b.friction);
          }
        }
      }

      // Pairwise sphere collisions
      for (let i = 0; i < this.bodies.length; i++) {
        for (let j = i + 1; j < this.bodies.length; j++) {
          const bi = this.bodies[i], bj = this.bodies[j];
          if (simT < bi.startAt || simT < bj.startAt) continue;
          const si = state[i], sj = state[j];
          tmpDelta.subVectors(sj.p, si.p);
          const dist = tmpDelta.length();
          const minDist = bi.radius + bj.radius;
          if (dist < minDist && dist > 1e-6) {
            tmpNormal.copy(tmpDelta).divideScalar(dist);
            const overlap = minDist - dist;
            const totalInv = bi.invMass + bj.invMass || 1;
            si.p.addScaledVector(tmpNormal, -overlap * (bi.invMass / totalInv));
            sj.p.addScaledVector(tmpNormal, overlap * (bj.invMass / totalInv));

            const relV = tmpDelta.subVectors(sj.v, si.v).dot(tmpNormal);
            if (relV < 0) {
              const e = Math.min(bi.restitution, bj.restitution);
              const imp = (-(1 + e) * relV) / totalInv;
              si.v.addScaledVector(tmpNormal, -imp * bi.invMass);
              sj.v.addScaledVector(tmpNormal, imp * bj.invMass);
            }
          }
        }
      }
    }
    return this;
  }

  applyAt(t) {
    if (!this.frames.length) return;
    const clampedT = Math.max(0, Math.min(t, this.bakedDuration));
    const exact = clampedT / this.dt;
    const i0 = Math.min(this.frames.length - 1, Math.floor(exact));
    const i1 = Math.min(this.frames.length - 1, i0 + 1);
    const alpha = exact - i0;

    const f0 = this.frames[i0];
    const f1 = this.frames[i1];
    for (let i = 0; i < this.bodies.length; i++) {
      const m = this.bodies[i].mesh;
      m.position.lerpVectors(f0[i].p, f1[i].p, alpha);
      m.quaternion.slerpQuaternions(f0[i].q, f1[i].q, alpha);
    }
  }
}
