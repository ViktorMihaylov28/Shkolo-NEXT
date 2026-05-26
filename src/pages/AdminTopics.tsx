import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

export default function AdminTopics() {
  const navigate = useNavigate();
  useEffect(() => { navigate("/admin/curriculum", { replace: true }); }, [navigate]);
  return null;
}
