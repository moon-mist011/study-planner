export function hasAdminRole(tokenResult) {
  return tokenResult?.claims?.role === "admin";
}

export function updateAdminRoleClaim(claims, action) {
  const updatedClaims = { ...claims };
  if (action === "grant") {
    updatedClaims.role = "admin";
  } else {
    delete updatedClaims.role;
  }
  return updatedClaims;
}

export function isAdminPath(pathname) {
  return pathname.replace(/\/+$/, "") === "/admin";
}
