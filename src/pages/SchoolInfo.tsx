import { useEffect, useState } from "react";
import { School, Phone, Globe, Mail, MapPin, Banknote, Building2, UserCog, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SchoolConfig, fetchSchoolConfig } from "@/lib/school";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

interface InfoRowProps {
  label: string;
  value: string;
  icon?: typeof School;
}

function InfoRow({ label, value, icon: Icon }: InfoRowProps) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2.5 border-b last:border-0">
      {Icon && <Icon className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />}
      <div className="flex-1 min-w-0">
        <span className="text-xs text-muted-foreground block">{label}</span>
        <span className="text-sm font-medium">{value}</span>
      </div>
    </div>
  );
}

export default function SchoolInfo() {
  const [cfg, setCfg] = useState<SchoolConfig | null>(null);

  useEffect(() => {
    fetchSchoolConfig(supabase).then(setCfg);
  }, []);

  if (!cfg) return <div className="p-8 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
          <School className="h-7 w-7 text-primary" />
          Информация за училището
        </h1>
        <p className="text-muted-foreground mt-1">{cfg.shortName}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Обща информация</CardTitle>
          <CardDescription>Пълни данни за учебното заведение</CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          <InfoRow label="Пълно (официално) име" value={cfg.fullName} icon={Building2} />
          <InfoRow label="Кратко име" value={cfg.shortName} />
          <InfoRow label="Вид" value={cfg.kind} />
          {cfg.directorName && <InfoRow label="Директор" value={cfg.directorName} icon={UserCog} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Контакти и адрес</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          <InfoRow label="Населено място" value={cfg.city} icon={MapPin} />
          <InfoRow label="Адрес" value={cfg.address} />
          <InfoRow label="Телефон" value={cfg.phone} icon={Phone} />
          <InfoRow label="Уеб сайт" value={cfg.website} icon={Globe} />
          <InfoRow label="Ел. поща" value={cfg.email} icon={Mail} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Banknote className="h-5 w-5 text-primary" />
            Банкова сметка
          </CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          <InfoRow label="IBAN" value={cfg.iban} />
          <InfoRow label="BIC" value={cfg.bic} />
          <InfoRow label="Банка" value={cfg.bank} />
        </CardContent>
      </Card>
    </div>
  );
}
