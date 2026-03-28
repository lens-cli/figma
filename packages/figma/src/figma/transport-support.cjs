const TRANSPORT_SUPPORT = {
  "copy.props": ["browser"],
  "paste.props": ["browser"],
  key: ["browser"],
  eval: ["cdp", "plugin"],
};

const TRANSPORT_LABELS = {
  browser: "the browser transport",
  cdp: "CDP",
  plugin: "the plugin transport",
};

function requiredTransports(sub) {
  return TRANSPORT_SUPPORT[sub] || null;
}

function supportsTransport(sub, transport) {
  const required = requiredTransports(sub);
  if (!required) return true;
  return required.includes(transport);
}

function assertTransportSupports(sub, transport) {
  const required = requiredTransports(sub);
  if (!required || required.includes(transport)) return;

  const allowed = required.map((entry) => TRANSPORT_LABELS[entry] || entry).join(" or ");
  const current = TRANSPORT_LABELS[transport] || transport;
  throw new Error(
    `${sub} runs on ${allowed} only. Current transport: ${current}. Use --browser, --cdp or --plugin to pick a transport.`,
  );
}

module.exports = {
  TRANSPORT_SUPPORT,
  assertTransportSupports,
  requiredTransports,
  supportsTransport,
};
