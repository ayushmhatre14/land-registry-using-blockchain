import { createContext, useContext, useEffect, useState } from "react";
import { apiRequest, getToken, setToken } from "../lib/api";
import {
  connectMetaMask,
  getSilentMetaMaskAccount,
  isMetaMaskInstalled,
  parseMetaMaskError,
} from "../lib/metamask";
import { ethers } from "ethers";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [metamaskAddress, setMetamaskAddress] = useState("");

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
    } else {
      apiRequest("/auth/me")
        .then((res) => setUser(res.user))
        .catch(() => {
          setToken(null);
          setUser(null);
        })
        .finally(() => setLoading(false));
    }

    if (!isMetaMaskInstalled()) return;

    getSilentMetaMaskAccount().then(setMetamaskAddress);

    const handleAccountsChanged = (accounts) => {
      const addr = accounts?.[0] ? ethers.getAddress(accounts[0]) : "";
      setMetamaskAddress(addr);
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    return () => {
      window.ethereum?.removeListener?.("accountsChanged", handleAccountsChanged);
    };
  }, []);

  async function login(email, password) {
    const res = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }

  async function register(name, email, password) {
    const res = await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }

  async function loginWithMetaMask(registrationDetails = null, { chooseAccount = false } = {}) {
    try {
      const { signer, address } = await connectMetaMask(31337, { chooseAccount });
      setMetamaskAddress(address);

      const challenge = await apiRequest(
        `/auth/nonce?address=${encodeURIComponent(address)}`
      );
      const signature = await signer.signMessage(challenge.message);

      const res = await apiRequest("/auth/metamask", {
        method: "POST",
        body: JSON.stringify({
          address,
          signature,
          nonceToken: challenge.nonceToken,
          ...(registrationDetails || {}),
        }),
      });

      if (res.needsRegistration) {
        return { needsRegistration: true, address: res.address };
      }

      setToken(res.token);
      setUser(res.user);
      return { needsRegistration: false, user: res.user };
    } catch (err) {
      const parsed = parseMetaMaskError(err);
      throw new Error(parsed.message);
    }
  }

  function logout() {
    setToken(null);
    setUser(null);
  }

  const walletMismatch = Boolean(
    user &&
      metamaskAddress &&
      user.walletAddress.toLowerCase() !== metamaskAddress.toLowerCase()
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        metamaskAddress,
        metamaskInstalled: isMetaMaskInstalled(),
        walletMismatch,
        login,
        register,
        loginWithMetaMask,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
