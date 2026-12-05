/* globals THREE */

// glass brain: faint where the surface faces the camera, more opaque towards the silhouette
const vertexShader = `
varying vec3 vNormalView;
varying vec3 vPositionView;
void main(){
  vNormalView = normalMatrix * normal;
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vPositionView = p.xyz;
  gl_Position = projectionMatrix * p;
}`;
const fragmentShader = `
uniform vec3 glowColor;
uniform float base;
uniform float rim;
uniform float strength;
varying vec3 vNormalView;
varying vec3 vPositionView;
void main(){
  float f = 1.0 - abs(dot(normalize(vNormalView), normalize(vPositionView)));
  gl_FragColor = vec4(glowColor, strength * (base + rim * pow(clamp(f, 0.0, 1.0), 2.5)));
}`;

const glassMaterial = ({color, base, rim, strength, side}) => new THREE.ShaderMaterial({
  uniforms: {
    glowColor: {type: 'c', value: new THREE.Color(color)},
    base: {type: 'f', value: base},
    rim: {type: 'f', value: rim},
    strength: {type: 'f', value: strength}
  },
  vertexShader,
  fragmentShader,
  side,
  transparent: true,
  depthWrite: false
});

const loadScript = async (path, testScriptPresent) => {
  await new Promise((resolve, reject) => {
    if(testScriptPresent && testScriptPresent()) {
      console.log("[loadScript] Script", path, "already present, not loading it again");
      resolve();
    }
    var s = document.createElement("script");
    s.src = path;
    s.onload=function () {
      document.body.appendChild(s);
      console.log("Loaded", path);
      resolve();
    };
    s.onerror=function(err) {
      console.error('ERROR');
      reject(err);
    };
    document.body.appendChild(s);
  });
};

const _loadAllScripts = async () => {
  // await loadScript('http://localhost/libs/three.js/r119/build/three.min.js', () => typeof window.THREE !== "undefined");
  // await loadScript('http://localhost/libs/three.js/r119/examples/js/modifiers/SubdivisionModifier.js', () => typeof window.THREE.SubdivisionModifier !== "undefined");
  // await loadScript('http://localhost/libs/three.js/r119/examples/js/controls/TrackballControls.js', () => typeof window.THREE.TrackballControls !== "undefined");
  // await loadScript('http://localhost/libs/three.js/r119/examples/js/loaders/PLYLoader.js', () => typeof window.THREE.PLYLoader !== "undefined");
  // await loadScript('http://localhost/libs/pako/0.2.5/pako.min.js', () => typeof window.pako !== "undefined");
  // await loadScript('http://localhost/structjs/struct.js', () => typeof window.Struct !== "undefined");
  // await loadScript('http://localhost/mrijs-neuroanatomy/mri.js', () => typeof window.MRI !== "undefined");

  await loadScript('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r119/build/three.min.js', () => typeof window.THREE !== "undefined");
  await loadScript('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r119/examples/js/modifiers/SubdivisionModifier.js', () => typeof window.THREE.SubdivisionModifier !== "undefined");
  await loadScript('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r119/examples/js/controls/TrackballControls.js', () => typeof window.THREE.TrackballControls !== "undefined");
  await loadScript('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r119/examples/js/loaders/PLYLoader.js', () => typeof window.THREE.PLYLoader !== "undefined");
  await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pako/1.0.5/pako.min.js', () => typeof window.pako !== "undefined");
  await loadScript('https://cdn.rawgit.com/r03ert0/structjs/v0.0.1/struct.js', () => typeof window.Struct !== "undefined");
  await loadScript('https://cdn.jsdelivr.net/gh/neuroanatomy/mrijs/mri.js', () => typeof window.MRI !== "undefined");
};

// eslint-disable-next-line max-statements
const _initRender = ({assetsPath, backgroundColor, alpha, elemId, brainColor}) => {
  // init renderer
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: false // to allow screenshot
  });
  renderer.setPixelRatio( window.devicePixelRatio );
  renderer.setClearColor( backgroundColor, alpha );
  const width=document.querySelector(`#${elemId}`).clientWidth;
  const height=document.querySelector(`#${elemId}`).clientHeight;
  renderer.setSize(width, height);
  document.querySelector(`#${elemId}`).appendChild(renderer.domElement);

  // create a scene
  const scene = new THREE.Scene();
  scene.background = null;

  // add a camera to the scene
  const camera = new THREE.PerspectiveCamera(35, width / height, 10, 500 );
  camera.position.set(0, 0, 40);
  scene.add(camera);

  // add a trackball camera contol
  // cameraControls = new THREE.OrbitControls( camera, document.getElementById(elemId) )
  const cameraControls = new THREE.TrackballControls( camera, document.getElementById(elemId) );
  cameraControls.rotateSpeed=10;

  /*
    cameraControls.addEventListener('mousewheel', () => {console.log('mousewheel');});//cameraControls.update);
    cameraControls.addEventListener('mousemove', () => {console.log('mousemove');});//cameraControls.update()});
    cameraControls.addEventListener('mouseup', () => {console.log('mouseup');});//cameraControls.update);

    cameraControls.addEventListener('mousewheel', () => {cameraControls.update()});
    cameraControls.addEventListener('mousemove', () => {cameraControls.update()});
    cameraControls.addEventListener('mouseup', () => {cameraControls.update()});
  */

  // add lights: a soft fill, and a key light that follows the camera (upper left, in front)
  scene.add( new THREE.HemisphereLight( 0xffffff, 0x303040, 0.6 ) );
  const key = new THREE.DirectionalLight( 0xffffff, 0.7 );
  key.position.set( -15, 20, 10 );
  key.target.position.set( 0, 0, -45 );
  camera.add( key );
  camera.add( key.target );

  // add the translucent brain mesh
  var oReq = new XMLHttpRequest();
  oReq.open('GET', assetsPath + '/lrh3.ply', true);
  oReq.responseType='text';
  // eslint-disable-next-line max-statements
  oReq.onload = function() {
    var tmp=this.response;
    var buffergeometry=new THREE.PLYLoader().parse(tmp);
    var geometry = new THREE.Geometry().fromBufferGeometry(buffergeometry);
    geometry.mergeVertices();
    geometry.sourceType = 'ply';

    geometry.computeFaceNormals();
    geometry.computeVertexNormals();

    var modifier = new THREE.SubdivisionModifier(2);
    geometry = modifier.modify(geometry);

    // hack
    for(var i=0; i<geometry.vertices.length; i++) {
      geometry.vertices[i].x*=0.14;
      geometry.vertices[i].y*=0.14;
      geometry.vertices[i].z*=0.14;
      geometry.vertices[i].y+=3;
      geometry.vertices[i].z-=2;
    }

    geometry.computeFaceNormals();
    geometry.computeVertexNormals();

    // far side first and fainter, then the near side
    [
      {color: 0xaebfd6, base: 0.03, rim: 0.5, strength: 0.4, side: THREE.BackSide},
      {color: brainColor, base: 0.04, rim: 0.6, strength: 1, side: THREE.FrontSide}
    ].forEach((layer, i) => {
      const brain = new THREE.Mesh(geometry, glassMaterial(layer));
      brain.renderOrder = i + 1;
      scene.add(brain);
    });
    //render();
  };

  oReq.onerror=function(err) {
    console.error('ERROR', err);
    throw new Error("Unable to initialise Translucent");
  };

  oReq.send();

  return [scene, renderer, camera, cameraControls];
};

const _render = (scene, renderer, cameraControls, camera) => {
  cameraControls.update();
  renderer.render( scene, camera );
};

const _animate = (scene, renderer, cameraControls, camera) => {
  requestAnimationFrame( () => { _animate(scene, renderer, cameraControls, camera); } );
  _render(scene, renderer, cameraControls, camera);
};
export default class Translucent {
  constructor ({
    elemId="",
    assetsPath="./",
    backgroundColor=0,
    alpha=1,
    brainColor=0xcfdcee
  }) {
    this.scene = null;
    this.renderer = null;
    this.camera = null;
    this.cameraControls = null;
    this.brain = null;
    this.elemId = elemId;
    this.assetsPath = assetsPath;
    this.backgroundColor = backgroundColor;
    this.alpha = alpha;
    this.brainColor = brainColor;
  }

  async init () {
    console.log("init tr");
    await _loadAllScripts();
    ([this.scene, this.renderer, this.camera, this.cameraControls] = _initRender({
      assetsPath: this.assetsPath,
      elemId: this.elemId,
      backgroundColor: this.backgroundColor,
      alpha: this.alpha,
      brainColor: this.brainColor
    }));
    _animate(this.scene, this.renderer, this.cameraControls, this.camera);
  }
}
