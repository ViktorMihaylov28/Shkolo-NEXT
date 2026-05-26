import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

interface Topic {
  id: string;
  order_no: number;
  title: string;
  subject_id: string;
}

export default function StudentTopics() {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState<any[]>([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSubjects();
  }, []);

  useEffect(() => {
    if (selectedSubject && user) {
      loadTopics();
    }
  }, [selectedSubject, user]);

  const loadSubjects = async () => {
    const { data } = await supabase
      .from("subjects")
      .select("id, name")
      .order("name");
    setSubjects(data ?? []);
    setLoading(false);
  };

  const loadTopics = async () => {
    if (!user || !selectedSubject) return;
    setLoading(true);
    const { data: studentData } = await supabase
      .from("students")
      .select("class_id")
      .eq("user_id", user.id)
      .single();
    if (!studentData) {
      toast.error("No class assigned");
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from("curriculum_topics")
      .select("id, order_no, title")
      .eq("class_id", studentData.class_id)
      .eq("subject_id", selectedSubject)
      .order("order_no");
    if (error) {
      toast.error("Error: " + error.message);
      setTopics([]);
      setLoading(false);
      return;
    }
    setTopics((data ?? []) as any);
    setLoading(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Topics</h1>
        <p className="text-muted-foreground">View your curriculum topics</p>
      </div>

      <div className="max-w-xs">
        <Select value={selectedSubject} onValueChange={setSelectedSubject}>
          <SelectTrigger><SelectValue placeholder="Select subject..." /></SelectTrigger>
          <SelectContent>
            {subjects.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : (
        <div className="grid gap-2">
          {topics.map((t) => (
            <Card key={t.id}>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="h-3 w-3 rounded-full bg-gray-300" />
                <span>
                  {t.order_no}. {t.title}
                </span>
              </CardContent>
            </Card>
          ))}
          {topics.length === 0 && selectedSubject && (
            <p className="text-muted-foreground">No topics added yet for this subject</p>
          )}
        </div>
      )}
    </div>
  );
}
