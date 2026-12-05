/* globals THREE, MRI */

import Translucent from "./translucent.js";

const BLOB_COLOR = 0xe8453c;

// the surface-nets winding must be counter-clockwise seen from outside, or the lighting is inside out
const _orientOutwards = (geometry) => {
  const {vertices, faces} = geometry;
  const volume = faces.reduce((sum, f) => sum + vertices[f.a].dot(new THREE.Vector3().crossVectors(vertices[f.b], vertices[f.c])), 0);
  if (volume < 0) {
    faces.forEach((f) => { [f.b, f.c] = [f.c, f.b]; });
  }
};

// eslint-disable-next-line max-statements
const _drawResult = (result, self) => {
  self.cluster.vertices.length = 0;
  self.cluster.faces.length = 0;

  for (let i = 0; i < result.vertices.length; ++i) {
    var v = result.vertices[i];
    var s = self.voxelToViewer ? self.voxelToViewer.scale : 0.5;
    self.cluster.vertices.push(new THREE.Vector3(v[0] * s, v[1] * s, v[2] * s));
  }

  for (let i = 0; i < result.faces.length; ++i) {
    const f = result.faces[i];
    if (f.length === 3) {
      self.cluster.faces.push(new THREE.Face3(f[0], f[1], f[2]));
    } else if (f.length === 4) {
      self.cluster.faces.push(new THREE.Face4(f[0], f[1], f[2], f[3]));
    } else {
      // Polygon needs to be subdivided
    }
  }

  _orientOutwards(self.cluster);
  self.cluster.computeFaceNormals();
  self.cluster.computeVertexNormals();

  self.cluster.verticesNeedUpdate = true;
  self.cluster.elementsNeedUpdate = true;
  self.cluster.normalsNeedUpdate = true;

  self.cluster.computeBoundingBox();
  self.cluster.computeBoundingSphere();

  if (self.surfacemesh !== null) {
    self.tr.scene.remove(self.surfacemesh);
    self.surfacemesh.geometry.dispose();
    self.surfacemesh.material.dispose();
    self.surfacemesh = null;
  }
  self.surfacemesh = new THREE.Mesh(self.cluster, new THREE.MeshLambertMaterial({color: BLOB_COLOR}));
  self.tr.scene.add(self.surfacemesh);

  // position of voxel (0, 0, 0): given by the caller, otherwise the volume is centred on the origin
  const [x, y, z] = self.voxelToViewer ? self.voxelToViewer.offset : self.cmap.dim.map((d) => -d / 4.0);
  self.surfacemesh.position.set(x, y, z);
};

export default class TranslucentCluster {
  constructor (pars = {assetsPath: "./"}) {
    this.assetsPath = pars.assetsPath;
    // optional {scale, offset: [x, y, z]}: viewer position = voxel index * scale + offset
    this.voxelToViewer = pars.voxelToViewer;
    this.cluster = {
      vertices: [],
      faces: []
    };
    this.flagDataLoaded = false;
    this.cmap = {
      dim: [0, 0, 0]
    };
    this.surfacemesh = null;

    this.tr = new Translucent(pars);
    this.snw = new Worker(this.assetsPath + "surfacenets.worker.js", {type: "module"});
  }

  updateMesh (field) {
    this.cmap = field;

    // Create surface mesh
    this.cluster = new THREE.Geometry();

    this.snw.postMessage([
      field.dim,
      field.datatype,
      [1, 1, 1], // field.pixdim,
      field.level,
      field.data
    ]);
  }

  createEmptyData (dim) {
    const data = new Float32Array(dim[0] * dim[1] * dim[2]);
    let i;
    for (i = 0; i < dim[0] * dim[1] * dim[2]; i++) {
      data[i] = 0;
    }
    this.cmap = {
      data,
      dim,
      level: 0.1
    };
    this.updateMesh(this.cmap);
    this.flagDataLoaded = true;
  }

  async createTestData (path) {
    var m = new MRI();
    await m.init();
    await m.loadMRIFromPath(path);

    this.cmap = {
      dim: m.dim,
      datatype: m.datatype,
      pixdim: m.pixdim,
      data: m.data,
      level: 0.06
    };
    this.updateMesh(this.cmap);
    this.flagDataLoaded = true;
  }

  async init () {
    await this.tr.init();
    await this.createTestData(this.assetsPath + 'demo-data/1.average-phir.nii.gz');

    this.snw.addEventListener('message', (event) => {
      const {vertices, faces} = event.data;
      _drawResult({vertices, faces}, this);
    });
  }
}
