import { usagePolicy } from "@/lib/usage-policy";
import { Languages, AudioLines, Captions, Sparkles, Clock } from "lucide-react";
const displayRows = [
  { action: "lookups", icon: Languages },
  { action: "uploads", icon: AudioLines },
  { action: "youtube-imports", icon: Captions },
  { action: "custom-lessons", icon: Sparkles },
] as const;
export function UsageSummary() {
  return (
    <div className="usage-summary">
      <table>
        <caption>
          Daily demo allowances <small>A little practice, every day</small>
        </caption>
        <thead>
          <tr>
            <th>Feature</th>
            <th>Guest</th>
            <th>Signed in</th>
          </tr>
        </thead>
        <tbody>
          {displayRows.map(({ action, icon: Icon }) => (
            <tr key={action}>
              <th scope="row">
                <span>
                  <Icon size={16} aria-hidden="true" />
                  {usagePolicy[action].label}
                </span>
              </th>
              <td>
                <b>{usagePolicy[action].guest}</b>
                <small> / day</small>
              </td>
              <td>
                <b>{usagePolicy[action].daily}</b>
                <small> / day</small>
              </td>
            </tr>
          ))}
          <tr>
            <th scope="row">
              <span>
                <Clock size={16} aria-hidden="true" />
                Per recording
              </span>
            </th>
            <td>5 min · 10 MB</td>
            <td>15 min · 50 MB</td>
          </tr>
        </tbody>
      </table>
      <p className="small muted">
        Daily allowances reset at midnight Pacific. Shared service budgets may
        run out sooner. <em>Account places are limited;</em> guests are welcome.
      </p>
    </div>
  );
}

