import * as THREE from "three";

const STAGES = [0, 20, 40, 60, 80];
const VISIBILITY_INTERVAL = 0.15;
const EDGE_MARGIN = 0.05;
const HIDDEN_SAMPLES_REQUIRED = 2;

export function createMonsterMotion(scene, camera, objects) {
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const raycaster = new THREE.Raycaster();
  const cameraPosition = new THREE.Vector3();
  const runtimes = {};

  for (const [name, object, end] of [
    ["main", objects.mainMonster, objects.mainEnd],
    ["crawler", objects.crawler, objects.crawlerEnd],
    ["shyboy", objects.shyboy, objects.shyboyEnd],
  ]) {
    if (!object || !end) {
      console.error(`[Monster] Missing model or end marker for ${name}.`);
      continue;
    }
    object.updateWorldMatrix(true, true);
    end.updateWorldMatrix(true, false);
    const start = object.getWorldPosition(new THREE.Vector3());
    const destination = end.getWorldPosition(new THREE.Vector3());
    if (name === "crawler" || name === "shyboy") {
      destination.y = start.y;
    }
    runtimes[name] = {
      name, object, start, destination,
      localPosition: object.position.clone(),
      rotation: object.quaternion.clone(),
      scale: object.scale.clone(),
      initiallyVisible: object.visible,
      actual: 0,
      target: 0,
      visible: false,
      targetVisible: false,
      pending: false,
      visibilityTimer: 0,
      hiddenSamples: 0,
    };
    end.visible = false;
  }

  function worldPosition(runtime, progress) {
    return new THREE.Vector3().lerpVectors(runtime.start, runtime.destination, progress);
  }

  function place(runtime, world) {
    const local = world.clone();
    if (runtime.object.parent) {
      runtime.object.parent.updateWorldMatrix(true, false);
      runtime.object.parent.worldToLocal(local);
    }
    runtime.object.position.copy(local);
    runtime.object.updateWorldMatrix(true, true);
  }

  function isVisible(runtime, world) {
    camera.updateWorldMatrix(true, false);
    runtime.object.updateWorldMatrix(true, true);
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    for (const plane of frustum.planes) {
      plane.constant += EDGE_MARGIN;
    }
    const bounds = new THREE.Box3().setFromObject(runtime.object);
    if (bounds.isEmpty()) {
      return false;
    }
    const current = runtime.object.getWorldPosition(new THREE.Vector3());
    bounds.translate(world.clone().sub(current));
    if (!frustum.intersectsBox(bounds)) {
      return false;
    }
    camera.getWorldPosition(cameraPosition);
    const center = bounds.getCenter(new THREE.Vector3());
    const points = [center];
    for (const x of [bounds.min.x, center.x, bounds.max.x]) {
      for (const y of [bounds.min.y, center.y, bounds.max.y]) {
        for (const z of [bounds.min.z, center.z, bounds.max.z]) {
          points.push(new THREE.Vector3(x, y, z));
        }
      }
    }
    raycaster.camera = camera;
    let testedPoint = false;
    for (const point of points) {
      if (!frustum.containsPoint(point)) {
        continue;
      }
      testedPoint = true;
      const direction = point.clone().sub(cameraPosition);
      const distance = direction.length();
      if (distance < 0.01) {
        return true;
      }
      raycaster.set(cameraPosition, direction.multiplyScalar(1 / distance));
      raycaster.near = 0.01;
      raycaster.far = Math.max(0, distance - 0.02);
      const blocked = raycaster.intersectObject(scene, true).some((hit) => {
        let currentObject = hit.object;
        while (currentObject) {
          if (!currentObject.visible || currentObject === runtime.object) {
            return false;
          }
          currentObject = currentObject.parent;
        }
        const material = Array.isArray(hit.object.material)
          ? hit.object.material[hit.face?.materialIndex ?? 0]
          : hit.object.material;
        return Boolean(material && material.visible && material.opacity > 0);
      });
      if (!blocked) {
        return true;
      }
    }
    // Keep an edge-intersecting model in place when no sample reaches the frustum.
    return !testedPoint;
  }

  function reset() {
    for (const runtime of Object.values(runtimes)) {
      runtime.object.position.copy(runtime.localPosition);
      runtime.object.quaternion.copy(runtime.rotation);
      runtime.object.scale.copy(runtime.scale);
      runtime.object.visible = runtime.initiallyVisible;
      runtime.actual = 0;
      runtime.target = 0;
      runtime.visible = false;
      runtime.targetVisible = false;
      runtime.pending = false;
      runtime.visibilityTimer = 0;
      runtime.hiddenSamples = 0;
    }
  }

  function update(name, value, deltaSeconds, checkVisibility = false) {
    const runtime = runtimes[name];
    if (!runtime) {
      return;
    }
    const targetStage = STAGES.reduce((stage, threshold) => value >= threshold ? threshold : stage, 0);
    if (targetStage !== runtime.target) {
      runtime.hiddenSamples = 0;
    }
    runtime.target = targetStage;
    runtime.pending = runtime.actual !== runtime.target;
    if (!runtime.pending && !checkVisibility) {
      return;
    }
    runtime.visibilityTimer -= deltaSeconds;
    if (runtime.visibilityTimer > 0) {
      return;
    }
    runtime.visibilityTimer = VISIBILITY_INTERVAL;
    const current = runtime.object.getWorldPosition(new THREE.Vector3());
    runtime.visible = isVisible(runtime, current);
    if (!runtime.pending) {
      runtime.targetVisible = runtime.visible;
      runtime.hiddenSamples = 0;
      return;
    }
    const target = worldPosition(runtime, runtime.target / 100);
    runtime.targetVisible = isVisible(runtime, target);
    runtime.hiddenSamples = !runtime.visible && !runtime.targetVisible
      ? runtime.hiddenSamples + 1
      : 0;
    if (runtime.hiddenSamples >= HIDDEN_SAMPLES_REQUIRED) {
      place(runtime, target);
      runtime.actual = runtime.target;
      runtime.pending = false;
      runtime.hiddenSamples = 0;
    }
  }

  return {
    runtimes,
    reset,
    update,
    isVisible(name) {
      const runtime = runtimes[name];
      return runtime ? isVisible(runtime, runtime.object.getWorldPosition(new THREE.Vector3())) : false;
    },
    placeAt(name, progress, from, to) {
      const runtime = runtimes[name];
      if (!runtime) {
        return;
      }
      place(runtime, new THREE.Vector3().lerpVectors(from ?? runtime.start, to ?? runtime.destination, progress));
    },
    position(name) {
      const runtime = runtimes[name];
      return runtime?.object.getWorldPosition(new THREE.Vector3());
    },
  };
}
