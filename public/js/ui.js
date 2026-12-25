export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'className') node.className = String(value);
    else if (key === 'text' || key === 'textContent') node.textContent = String(value);
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'ariaLabel') node.setAttribute('aria-label', String(value));
    else if (key === 'htmlFor') node.setAttribute('for', String(value));
    else if (key in node && !['id', 'name', 'title', 'type', 'value', 'placeholder', 'hidden'].includes(key)) {
      node[key] = value;
    } else {
      node.setAttribute(key, String(value));
    }
  }

  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === undefined || child === null) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export function formatMoney(priceCents) {
  const naira = Number(priceCents) / 100;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(naira);
}

export const formatPrice = formatMoney;
