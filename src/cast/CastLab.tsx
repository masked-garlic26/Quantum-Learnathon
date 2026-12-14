import { useRef, useState } from "react";
import { Button } from "../ui/Button";
import { Collector, type SheetKind } from "./Collector";
import { Keeper, type KeeperHandle } from "./Keeper";
import { Listener, type ListenerHandle } from "./Listener";
import { Statement, type StatementState } from "./Statement";

/** Step 1.2 section of the /lab test page: every cast member, moving. */
export function CastLab() {
  const [st, setSt] = useState<StatementState>("open");
  const [sheets, setSheets] = useState<SheetKind[]>([]);
  const [beating, setBeating] = useState(false);
  const keeper = useRef<KeeperHandle>(null);
  const listener = useRef<ListenerHandle>(null);

  return (
    <>
      <section className="lab__section">
        <h2 className="lab__h">The statement</h2>
        <div className="lab__row">
          {(["open", "rsa", "lattice", "stolen"] as const).map((s) => (
            <Button key={s} main={st === s} onClick={() => setSt(s)}>
              {{ open: "Open", rsa: "Locked with RSA", lattice: "Locked with a lattice", stolen: "Opened by a thief" }[s]}
            </Button>
          ))}
        </div>
        <div className="lab__row lab__cast">
          <Statement state={st} />
          <Statement state="open" />
          <Statement state="rsa" />
          <Statement state="lattice" />
          <Statement state="stolen" />
        </div>
        <p className="secondary">Left: live, driven by the buttons. Then each state, set instantly.</p>
      </section>

      <section className="lab__section">
        <h2 className="lab__h">The Keeper, the Collector, the Listener</h2>
        <div className="lab__row">
          <Button onClick={() => keeper.current?.arrive()}>Keeper arrives</Button>
          <Button onClick={() => setSheets((s) => [...s, "rsa"])}>Copy a sheet</Button>
          <Button onClick={() => setSheets((s) => [...s, ...Array<SheetKind>(6).fill("rsa")])}>Copy six</Button>
          <Button onClick={() => setSheets((s) => [...s, "lattice"])}>Copy a relocked sheet</Button>
          <Button onClick={() => setSheets((s) => s.map((k) => (k === "rsa" ? "opened" : k)))}>Open every RSA copy</Button>
          <Button onClick={() => setSheets([])}>Clear the stack</Button>
          <Button onClick={() => listener.current?.pulse()}>Listener: one pulse</Button>
          <Button
            onClick={() => {
              listener.current?.beat(beating ? null : 420);
              setBeating(!beating);
            }}
          >
            {beating ? "Listener: stop" : "Listener: beat every 0.42 s"}
          </Button>
        </div>
        <div className="lab__row lab__cast lab__cast--figures">
          <div className="lab__figure">
            <Keeper ref={keeper} />
            <span className="secondary">Keeper</span>
          </div>
          <div className="lab__figure">
            <Collector sheets={sheets} />
            <span className="secondary">Collector · {sheets.length} copies</span>
          </div>
          <div className="lab__figure">
            <Listener ref={listener} />
            <span className="secondary">Listener</span>
          </div>
        </div>
      </section>
    </>
  );
}
