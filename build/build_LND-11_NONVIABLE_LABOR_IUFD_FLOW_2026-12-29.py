# Build: FD-LND-11 NON-VIABLE LABOR / IUFD flow diagram (29 Dec 2026). One landscape page, house style (fd_common).
# Clinical text condensed from Doc's FD-LND-11 v0.2 algorithm (signed off 29 Dec 2026); doses verbatim. No status tags.
import os, sys, subprocess
sys.dont_write_bytecode = True
sys.path.insert(0, "/workspace/grok-obgyn/cards/flow-diagrams/")
from fd_common import *
from reportlab.platypus import Paragraph

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "LND-11_NONVIABLE_LABOR_IUFD_FLOW_2026-12-29.pdf")
c = new_canvas(OUT, "FD-LND-11 Non-Viable Labor / IUFD: What To Do Now")
header(c, "NON-VIABLE LABOR / IUFD: WHAT TO DO NOW",
       "FD-LND-11 \u00b7 Companion to LND-11 \u00b7 ACOG/SMFM OCC 10 (reaffirmed 2025) \u00b7 FIGO 2023 \u00b7 RCOG GTG 55 \u00b7 Labor and delivery \u00b7 Decision support only, not unit policy",
       "Last reviewed: Dec 2026", "")
howto(c, "<b>HOW TO READ THIS CHART:</b> start at Tree 0 and confirm absent fetal cardiac activity before any induction. Not for a living fetus. "
         "Shaded rectangles are actions. Doses repeat the LND-11 card; if they differ, the card wins.", h=13)
key(c, [(WHITE, "WHITE = screen / counsel"), (LIGHT, "LIGHT GRAY = induction choice"), (MID, "MID GRAY = scar / individualize"), (DARK, "DARK GRAY = emergency gate")], y=65)

def band(x, y, w, text, fill=NAVY, h=11):
    rect(c, x, y, w, h, fill=fill, stroke=fill, lw=0.6)
    draw_para(c, "<b>%s</b>" % text, x + 5, y + 1, w - 10, h - 2, 7.0, 5.8, WHITE, valign="middle", tag="band")

def cell(x, y, w, h, text, fill=WHITE, size=6.2, color=TEXT, tag="", pad=3, align=TA_LEFT, stroke=NAVY):
    rect(c, x, y, w, h, fill=fill, stroke=stroke, lw=0.6)
    return draw_para(c, text, x + pad, y + 1.5, w - 2 * pad, h - 3, size, 5.0, color, align=align, valign="middle", tag=tag)

# ---------------- TREE 0 ----------------
X0, W = 20, PW - 40
band(X0, 79, W, "TREE 0 \u00b7 START: CONFIRM AND SCREEN (EVERY PATIENT)")
pill(c, X0, 92, 104, 48, "SUSPECTED IUFD / NON-VIABLE LABOR", "Confirmed IUFD, or labor / induction of a previable non-viable fetus.", tag="start")
arrow(c, [(124, 121), (131, 121)])
hexagon(c, 131, 92, 150, 36, "1. ABSENT FETAL CARDIAC ACTIVITY ON ULTRASOUND?", "Confirm and document.", tsize=6.8, bsize=6.0, tag="t0-1")
arrow(c, [(206, 128), (206, 129)])
cell(131, 128.5, 150, 15, "<b>STOP</b> if cardiac activity present or uncertain: not this algorithm. Reassess viability.", size=5.8, tag="stop")
arrow(c, [(281, 110), (288, 110)])
hexagon(c, 288, 92, 150, 36, "2. MATERNAL EMERGENCY GATE?", "Sepsis, heavy bleeding / abruption, severe-range BP / HELLP, DIC, instability.", tsize=6.8, bsize=5.8, tag="t0-2")
arrow(c, [(438, 110), (446, 110)])
chip(c, 442, 103, "YES", size=5.8)
action(c, 446, 92, 150, 40, "TREE 3 EMERGENCY GATES FIRST \u00b7 DARK GRAY", "Stabilize mother; then return here. Suspected rupture \u2192 LND-10. Sepsis \u2192 SYS-03 first.", fill=DARK, fg=WHITE, tsize=6.2, bsize=5.8, tag="gate")
action(c, 602, 92, 170, 48, "3. BASELINE \u00b7 LIGHT GRAY",
       "CBC/platelets, type &amp; screen, <b>Kleihauer-Betke now</b>, Rh status; coags/fibrinogen if abruption, preeclampsia, sepsis, prolonged retention, or neuraxial planned. Review uterine scar (type, number), placental location, presentation, membrane status, GA.",
       fill=LIGHT, tsize=6.4, bsize=5.8, tag="base")
rect(c, X0, 143, W, 20, fill=KEYBG, stroke=SLATE, lw=0.6)
draw_para(c, "<b>Complete previa / suspected PAS</b> (late 2nd or 3rd tri) \u2192 planned cesarean, PAS team, blood ready (ANT-07).<br/><b>4. ROUTE BY GA BAND:</b> &lt;13w0d \u2192 GYN-02 / 1A&nbsp;&nbsp;|&nbsp;&nbsp;13w0d\u201323w6d \u2192 1B&nbsp;&nbsp;|&nbsp;&nbsp;24w0d\u201327w6d \u2192 1C&nbsp;&nbsp;|&nbsp;&nbsp;\u226528w0d \u2192 1D",
          25, 144, W - 10, 18, 6.3, 5.2, valign="middle", tag="route")

# ---------------- TREE 1 grid ----------------
band(X0, 166, W, "TREE 1 \u00b7 TRIMESTER \u00d7 UTERINE SCAR: MISOPROSTOL AND INDUCTION")
cols = [96, 232, 200, 224]
assert sum(cols) == W
xs = [X0]
for w in cols[:-1]: xs.append(xs[-1] + w)
heads = ["GA BAND", "NO UTERINE SCAR", "1 PRIOR LTCS", "\u22652 LTCS / CLASSICAL / T / TRANSMURAL MYOMECTOMY"]
y = 178
for i, htxt in enumerate(heads):
    cell(xs[i], y, cols[i], 12, "<b>%s</b>" % htxt, fill=LIGHT, size=6.3, align=TA_CENTER, tag="gh")
rows = [
 (["<b>1A. &lt;13w0d</b><br/>(GYN-02)"],
  ["<b>Surgery</b> (suction, GYN-02): hemorrhage, instability, infection, or patient choice.<br/><b>Medical:</b> misoprostol <b>800 mcg vaginally</b>; repeat no earlier than 3 h if needed. Use <b>misoprostol alone at CSM</b> (mifepristone is not on the CSM formulary for IUFD).<br/><b>Oxytocin: NOT for induction</b> (post-evacuation bleeding only, PP-01). Scar status does not change 1st-tri dosing. Rhogam if RhD-negative."],
  None, None, 36),
 (["<b>1B. 13w0d\u201323w6d</b>"],
  ["OCC 10: misoprostol <b>400\u2013600 mcg vaginally q3\u20136h</b><br/>FIGO 2023: <b>400 mcg buccal/SL/vaginal q3h</b> until expulsion.<br/>Vaginal if membranes intact &amp; minimal bleeding; buccal/SL if PPROM, bleeding, or preference."],
  ["Misoprostol acceptable at same doses (FIGO: safe &lt;28w with prior cesarean; PB 205: rupture &lt;1% in most series). Counsel.<br/>Alternative: Foley/Cook \u00b1 oxytocin."],
  ["Individualize (limited data). 2nd-tri misoprostol commonly used &lt;28w, or mechanical ripening \u00b1 oxytocin. MFM input. Cesarean/hysterotomy only for maternal indication."], 38),
 (["<b>1C. 24w0d\u201327w6d</b>"],
  ["<b>Two regimens side by side (no CSM default; attending chooses):</b><br/><b>A. ACOG/SMFM OCC 10 (&lt;28w):</b> 400\u2013600 mcg vaginally q3\u20136h<br/><b>B. FIGO 2023 / RCOG GTG 55:</b> 24w0d\u201324w6d 400 mcg q3h; 25w0d\u201327w6d 200 mcg buccal/SL/vaginal q4h"],
  ["OCC 10: lower doses (<b>200 mcg</b> per dose) may be preferred at 24\u201328w.<br/>Options: misoprostol <b>200 mcg q4\u20136h</b>, or Foley/Cook + oxytocin."],
  ["Individualize. Prefer Foley/Cook + oxytocin, or 200 mcg with counseling.<br/>Prior classical/transfundal: discuss repeat cesarean (OCC 10: reasonable option)."], 42),
 (["<b>1D. \u226528w0d</b>"],
  ["Standard induction (LND-03): misoprostol <b>25 mcg vaginally q3\u20136h</b>, or <b>oral 20\u201325 mcg q2h / 50\u2013100 mcg q4h</b>.<br/>FIGO 2023 fetal demise \u226528w: 25\u201350 mcg vaginally q4h, or 50\u2013100 mcg PO q2h. \u00b1 Foley/Cook \u2192 oxytocin once favorable (\u22654 h after last misoprostol)."],
  ["<b>NO MISOPROSTOL.</b><br/>Foley/Cook + oxytocin. TOLAC-style labor."],
  ["<b>NO MISOPROSTOL.</b><br/><b>2 prior LTCS:</b> Foley/Cook + cautious oxytocin after counseling, or planned repeat cesarean.<br/><b>Prior classical/T or transfundal:</b> repeat cesarean is a reasonable option (OCC 10); induction only after individualized counseling."], 44),
]
y = 190
fills = [WHITE, LIGHT, LIGHT, MID]
for ga, a, b, d, h in rows:
    cell(xs[0], y, cols[0], h, ga[0], fill=KEYBG, size=6.6, tag="ga")
    if b is None:
        cell(xs[1], y, cols[1] + cols[2] + cols[3], h, a[0], fill=WHITE, size=6.2, tag="r1a")
    else:
        cell(xs[1], y, cols[1], h, a[0], fill=LIGHT, size=6.1, tag="ra")
        cell(xs[2], y, cols[2], h, b[0], fill=LIGHT, size=6.1, tag="rb")
        cell(xs[3], y, cols[3], h, d[0], fill=MID, size=6.1, tag="rd")
    y += h
cell(X0, y, W, 13, "<b>Rupture surveillance (no FHR tracing):</b> watch maternal tachycardia, hypotension, new severe/scar pain, vaginal bleeding, loss of station, hematuria, shoulder-tip pain \u2192 suspected rupture: <b>LND-10</b>.", fill=WHITE, size=6.2, tag="rupt")
y += 13 + 3

# ---------------- lower panels (3 rows) ----------------
top = y
print("TOP", top)
bh = 10
g = 5
def panel(x, yy, w, title, body, h, size=6.0, fill=WHITE, tag=""):
    rect(c, x, yy, w, bh, fill=NAVY, stroke=NAVY, lw=0.6)
    draw_para(c, "<b>%s</b>" % title, x + 4, yy + 0.8, w - 8, bh - 1.5, 6.4, 5.2, WHITE, valign="middle", tag=tag + ":t")
    cell(x, yy + bh, w, h - bh, body, fill=fill, size=size, tag=tag)

# Row 1: route box | oxytocin rules | 2B AROM vs en caul
r1h = 50
c1w, c2w = 196, 262
c3w = W - c1w - c2w - 2 * g
x1, x2, x3 = X0, X0 + c1w + g, X0 + c1w + c2w + 2 * g
panel(x1, top, c1w, "ROUTE BOX (MISOPROSTOL)",
      "\u2022 Intact membranes, minimal bleeding, &lt;28w: <b>vaginal</b> (default)<br/>\u2022 PPROM / leaking fluid: <b>buccal or SL</b> (&lt;28w); oral (\u226528w)<br/>\u2022 Vaginal bleeding: avoid vaginal route (FIGO 2023)<br/>\u2022 \u226528w: vaginal or oral (LND-03; FIGO fetal demise)<br/>\u2022 SL / PO: more side effects (FIGO 2023)",
      r1h, size=5.7, tag="routebox")
panel(x2, top, c2w, "OXYTOCIN UNIVERSAL RULES (ALL GA)",
      "\u2022 <b>Never concurrent with misoprostol.</b> Start <b>\u22654 h after last misoprostol dose</b>, any route (LND-03 house).<br/>\u2022 Isotonic carrier only (0.9% NS or LR). Strict I&amp;O.<br/>\u2022 Water intoxication / Na+ watch: headache, nausea, lethargy, confusion, low UOP \u2192 BMP/Na+; consider rest pause.<br/>\u2022 Scarred uterus: clinical rupture surveillance (no FHR).",
      r1h, size=5.9, tag="oxyrules")
panel(x3, top, c3w, "TREE 2B \u00b7 AROM vs EN CAUL",
      "\u2022 <b>Keep intact / en caul</b> if any: 2nd trimester / previable; malpresentation before full dilation; unengaged presenting part or early latent phase.<br/>\u2022 <b>AROM reasonable:</b> \u226528w, vertex, engaged, active labor plateaued despite adequate contractions/oxytocin; OR membranes bulging at introitus impeding expulsion / arrest of descent after full dilation; OR IUPC needed for contraction assessment.<br/>\u2022 <b>Do not AROM:</b> only for fetal monitoring (no FSE needed); transverse lie or unengaged breech before full dilation.",
      r1h, size=5.8, tag="t2b")

# Row 2: oxytocin by GA, full width
yy = top + r1h + 3
r2h = 56
rect(c, X0, yy, W, bh, fill=NAVY, stroke=NAVY, lw=0.6)
draw_para(c, "<b>OXYTOCIN BY GESTATIONAL AGE</b>", X0 + 4, yy + 0.8, W - 8, bh - 1.5, 6.4, 5.2, WHITE, valign="middle", tag="oxyga:t")
cell(X0, yy + bh, W, r2h - bh,
     "\u2022 <b>&lt;13w0d:</b> not for induction; post-evacuation bleeding only. &nbsp;&nbsp;\u2022 <b>13w0d\u201327w6d</b> (2nd-line; sparse receptors): use if misoprostol avoided/failed/not tolerated, after Foley/Cook, or once cervix favorable.<br/>"
     "&nbsp;&nbsp;&nbsp;Standard-dose: institutional infusion (label midtrimester statement 10\u201320 mU/min; total \u226430 units/12 h due to water intoxication).<br/>"
     "&nbsp;&nbsp;&nbsp;<b>CSM concentrated high-dose protocol:</b> 100 units/1 L 0.9% NS or LR (100 mU/mL) or 50 units/500 mL; start 6 mL/h (10 mU/min), +6 mL/h q30 min, max 60 mL/h (100 mU/min). Attending OB/GYN order required. \u22654 h after misoprostol. Excluded: any prior uterine scar or grand multiparity. Isotonic fluid only; strict I&amp;O; Na+ surveillance; rest/diuresis pause after 12 h.<br/>"
     "\u2022 <b>\u226528w0d:</b> standard institutional protocol once favorable or with/after Foley/Cook. With 1\u20132 prior LTCS, oxytocin is preferred after mechanical ripening (misoprostol contraindicated). &nbsp;&nbsp;\u2022 <b>Third stage (all GA):</b> oxytocin 10\u201340 units in 500\u20131,000 mL infusion or 10 units IM; no IV push (PP-01). Retained placenta common in 2nd tri \u2192 PP-01.",
     size=6.0, tag="oxyga")

# Row 3: 2A malpresentation | 3A PPROM | 3B gates + 3C after
yy = yy + r2h + 3
r3h = 562 - yy
w2a, w3a = 236, 214
w3b = W - w2a - w3a - 2 * g
xa, xb, xc = X0, X0 + w2a + g, X0 + w2a + w3a + 2 * g
panel(xa, yy, w2a, "TREE 2A \u00b7 MALPRESENTATION (NON-VIABLE, NOT VERTEX)",
      "\u2022 Previa/PAS, unsafe classical scar, maternal hemorrhage/instability: cesarean for <b>maternal</b> indication.<br/>\u2022 &lt;24\u201328w breech / transverse / compound: vaginal delivery expected. <b>Keep membranes intact, deliver en caul.</b> Entrapped aftercoming head/parts: stop traction, suprapubic pressure, uterine relaxation with anesthesia, manual assistance. Cervical incisions last resort (experienced operator).<br/>\u2022 \u226528w breech: assisted vaginal breech delivery. ECV not required.<br/>\u2022 \u226528w transverse lie: ECV or internal podalic version by experienced operator with neuraxial (membranes intact or just ruptured). Impacted/neglected shoulder unsafe vaginally \u2192 cesarean for maternal safety. No oxytocin against impacted transverse lie.",
      r3h, size=5.6, tag="t2a")
panel(xb, yy, w3a, "TREE 3A \u00b7 PPROM / PREVIABLE PROM, NON-VIABLE FETUS",
      "<b>Delivery planned:</b><br/>\u2022 Buccal/SL misoprostol (&lt;28w) or oral (\u226528w) preferred over vaginal. Limit digital exams.<br/>\u2022 Scar needing balloon, afebrile \u2192 sterile Foley/Cook acceptable. Suspected IAI/sepsis \u2192 avoid balloon; expedite medically.<br/>\u2022 Fever, tachycardia, uterine tenderness, foul fluid \u2192 IV antibiotics (LND-04), expedite delivery, sepsis screen (SYS-03).<br/>\u2022 No routine antibiotic prophylaxis for late IUFD; no GBS prophylaxis (RCOG GTG 55). Scar and oxytocin rules unchanged.",
      r3h, size=5.6, tag="pprom")
rect(c, xc, yy, w3b, bh, fill=NAVY, stroke=NAVY, lw=0.6)
draw_para(c, "<b>TREE 3B \u00b7 EMERGENCY GATES &amp; COMORBIDITIES (AT ANY POINT)</b>", xc + 4, yy + 0.8, w3b - 8, bh - 1.5, 6.4, 5.2, WHITE, valign="middle", tag="g3b")
gates = [
 ("Sepsis / IAI", "Cultures, lactate, broad-spectrum IV antibiotics (LND-04/SYS-03); deliver for source control; ICU early."),
 ("Heavy bleeding / abruption / DIC", "CBC, fibrinogen, PT/INR, aPTT, type &amp; cross; correct before neuraxial; blood bank + anesthesia; PP-01."),
 ("Severe-range BP / PEC / HELLP", "Treat BP, magnesium (ANT-04); stabilize; vaginal delivery preferred unless mother unstable; no methylergonovine."),
 ("Previa / PAS", "Planned cesarean, PAS team (ANT-07)."),
 ("Suspected rupture", "LND-10: stop oxytocin, large-bore IVs, type &amp; cross, OR now."),
 ("RhD-negative", "Kleihauer-Betke, Rhogam per KB within 72 h."),
]
gy = yy + bh
gh3 = 9.4
for lab, txt in gates:
    hh = 15.0 if lab.startswith("Heavy") or lab.startswith("Severe") else 9.6
    cell(xc, gy, w3b, hh, "<b>%s:</b> %s" % (lab, txt), size=5.7, tag="gate:" + lab)
    gy += hh
if gy < yy + r3h - 0.5:
    rect(c, xc, gy, w3b, yy + r3h - gy, fill=WHITE, stroke=NAVY, lw=0.6)

strips(c, 564, [("3C \u00b7 AFTER DELIVERY",
  "<b>Active third stage:</b> oxytocin (PP-01 doses). Retained placenta / bleeding \u2192 PP-01; manual removal or suction curettage with analgesia. <b>Stillbirth workup (OCC 10):</b> offer autopsy; placental/cord/membrane pathology; microarray (amniocentesis before delivery best yield); KB; syphilis; APS panel; selected Coombs, A1c/glucose, tox. No routine inherited thrombophilia testing. <b>Bereavement care:</b> privacy, support person, memory making, spiritual care, social work, follow-up.", 22),
 ("APP ROUTING",
  "<b>LND-11 is PRIMARY</b> for confirmed IUFD / non-viable labor \u226513w0d \u00b7 <b>GYN-02 is PRIMARY</b> &lt;13w0d \u00b7 <b>SYS-03 opens FIRST when septic</b> (with LND-11 as source) \u00b7 <b>LND-10 opens FIRST</b> for suspected rupture \u00b7 Living fetus: never route to LND-11.", 13)], labw=78)
draw_para(c, "<b>Decision support only, not orders or unit policy. Doses to be checked against CSM pharmacy build.</b> Sources: as on LND-11 (ACOG/SMFM OCC 10; FIGO 2023; RCOG GTG 55; ACOG PB 200 &amp; PB 205; Pitocin label). IUFD = intrauterine fetal death; LTCS = low transverse cesarean; SL = sublingual.", 20, 601, PW - 40, 9, 5.4, 5.2, SLATE, tag="footer")
c.showPage(); c.save()
print("PROBLEMS", len(PROBLEMS), "row3", r3h)
if PROBLEMS:
    print("\n".join(PROBLEMS)); sys.exit(1)
subprocess.run(["pdftoppm", "-r", "200", "-png", "-singlefile", OUT, OUT[:-4]], check=True)
print("built", OUT, "lower top", top, "row3 h", r3h)
