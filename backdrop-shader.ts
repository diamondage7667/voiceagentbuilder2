/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
const vs = `precision highp float;

in vec3 position;

uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;

void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const fs = `precision highp float;

out vec4 fragmentColor;

// These uniforms are set by the JS code but are unused in this shader.
// They are kept in the shader declaration to prevent runtime errors.
uniform vec2 resolution;
uniform float rand;

void main() {
  fragmentColor = vec4(1.0, 1.0, 1.0, 1.0);
}
`;

export {fs, vs};
