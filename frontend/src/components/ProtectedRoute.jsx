import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { CardSkeleton } from "./ui";

export function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <CardSkeleton />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (role && user.role !== role) {
    return <Navigate to={user.role === "registrar" ? "/registrar" : "/citizen"} replace />;
  }

  return children;
}
