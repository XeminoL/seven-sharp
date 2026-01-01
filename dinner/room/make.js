const SVG = "http://www.w3.org/2000/svg";

const fill = (node, traits, children) => {
  for (const [name, value] of Object.entries(traits)) {
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (value !== null && value !== false) node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.filter((child) => child !== null));
  return node;
};

export const make = (tag, traits = {}, ...children) => fill(document.createElement(tag), traits, children);
export const draw = (tag, traits = {}, ...children) => fill(document.createElementNS(SVG, tag), traits, children);
export const find = (id) => document.getElementById(id);