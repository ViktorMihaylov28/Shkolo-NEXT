import { Link } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function Register() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-primary/5 to-primary/10">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="flex justify-center mb-3">
            <div className="h-16 w-16 rounded-2xl gradient-primary flex items-center justify-center shadow-lg">
              <GraduationCap className="h-8 w-8 text-primary-foreground" />
            </div>
          </div>
          <CardTitle className="text-2xl">Регистрация</CardTitle>
          <CardDescription>
            Администраторът ви създава акаунт. Ще получите имейл за активация с линк за задаване на парола.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button className="w-full h-11 text-base" asChild>
            <Link to="/auth">Към входа</Link>
          </Button>
          <p className="text-sm text-muted-foreground">
            Ако не сте получили имейл, проверете спам папката или се свържете с администратор.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}