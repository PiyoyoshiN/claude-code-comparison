// The portraits are opaque. Trace just the figure and equipment in their
// native 320 × 359 coordinates and use the same crop for both states.
const outlines={
  weaver:`M0 243L9 221 10 201 16 199 17 194 28 190 48 178 56 180 68 174 86 166
    Q79 145 85 143L100 132 97 120 98 109 90 118 94 102 82 112 91 90 82 97
    Q94 78 98 58L89 56 101 48Q130 16 150 26Q167 16 189 35Q205 46 208 77
    Q210 99 220 104L208 102 201 98 210 117 200 111 201 125 197 139
    Q214 152 202 165L209 171 214 168 220 151 225 148 228 141 224 142 230 126
    250 102 237 133 231 142 229 148 234 151 238 149 248 153 254 158 266 163
    275 172 276 182 284 191 285 203 281 211 290 223 290 231 299 236 298 245
    Q307 246 309 255V359H0Z`,
  smith:`M40 352Q21 289 37 248Q46 219 84 199L101 181 86 170 70 166 62 187
    41 188 34 182 32 168 25 171 18 160 21 153 10 139 11 111 16 111 10 95
    24 92 19 82 26 72 37 77 42 65 51 62 57 78 65 57 87 57 121 85 111 111
    97 113 89 130 93 140 116 158 120 135 129 120 136 116 135 95 130 92 134 75
    122 64 149 42 158 30 176 21 198 22Q242 28 244 65L247 91 241 89 244 104
    239 121 239 140 227 166 223 183 243 195 257 201Q279 220 282 267L277 287
    300 304 303 316 290 327 307 352Z`,
  archer:`M6 352V203L33 185 40 174 39 164 50 159 6 110 6 96 14 104 7 91
    15 90 30 107 20 82 24 78 41 102 35 82 41 77 54 99 47 78 50 75 67 96
    81 117 86 114 98 88Q107 50 122 39Q144 17 166 24Q193 31 209 102L217 125
    220 130 229 153 237 159 235 172 247 173 261 181Q258 141 246 106
    Q222 54 233 4L244 0 245 5Q259 5 249 15L246 14Q240 50 269 93Q289 126 295 165
    L300 181 314 189 298 192 305 242 302 246Q317 260 309 285L300 304 305 352Z
    M231 25L235 25 165 223 160 223Z`,
  tide:`M15 352L18 326 27 318 32 304 27 303 43 277 31 282 59 231
    Q66 209 83 197L84 188 92 172 104 171 101 158 89 155 85 147 87 124
    83 102 93 84 87 88 93 66 109 55 105 43 96 34Q118 10 148 15Q180 20 191 70
    Q208 75 193 88L187 97 188 121Q190 148 208 146L212 152 200 159 191 157
    184 147 177 130 174 153 166 172 182 192 200 181 218 157 215 151 223 132
    228 130Q200 112 228 72L258 39 242 44 273 9Q271 35 248 63Q217 100 240 110
    L288 36 286 28 314 5 307 48 304 34 254 114Q272 125 293 89L313 66 313 80
    Q293 141 268 143L256 144 252 163 240 165 230 184 249 182 265 186
    Q289 201 297 246L299 254 295 255 308 276 301 276 310 296 305 296 313 319 313 352Z`,
  conductor:`M0 359V314L5 288 38 211 52 201 92 180 101 165 110 163 103 148
    103 131 98 118 103 96Q100 80 118 63Q132 48 152 60Q173 48 193 68
    Q207 77 207 112L210 122 205 136 207 150 201 163 210 167 216 174 249 189
    290 156 294 158 254 194 274 205 287 220 310 290V359Z`
};

export function lockedPortrait(id){
  const shape='<svg xmlns="http://www.w3.org/2000/svg" width="320" height="359" viewBox="0 0 320 359">'+
    '<path d="'+outlines[id]+'"/></svg>';
  return '<img class="portrait unknown-role" alt="" src="data:image/svg+xml,'+encodeURIComponent(shape)+'">';
}

// A single hinge movement on the return screen, in time with the existing cue.
const lockFace=`<svg class="hard-dial" viewBox="0 0 96 96" fill="none" stroke="currentColor" aria-hidden="true">
  <circle cx="48" cy="48" r="41" fill="#171525" stroke-width="1.5"/>
  <circle class="dial-marks" cx="48" cy="48" r="36" stroke-width="5" pathLength="60" stroke-dasharray=".26 .74"/>
  <circle cx="48" cy="48" r="31" stroke="#9778b4"/>
  <path d="M48 1l4 9-4 8-4-8zM48 95l4-9-4-8-4 8zM1 48l9-4 8 4-8 4zM95 48l-9-4-8 4 8 4z" fill="#f4d993"/>
  <path class="dial-hinge" d="M37 51V40a11 11 0 0 1 22 0v8" stroke-width="4" stroke-linecap="round"/>
  <path d="M31 47l4-4h26l4 4v16l-17 8-17-8z" fill="#f5d28d"/>
  <path d="M34 49l3-3h22l3 3v12l-14 7-14-7z" stroke="#91623b"/>
  <path d="M46 57a4 4 0 1 1 4 0l1.6 6h-7.2z" fill="#35213f" stroke="none"/>
</svg>`;

export function hardUnlock(run,animate){
  // The first clear unlocks the last job and hard mode together. Revisiting
  // the results from the roster should retain the message without replaying it.
  if(run.phase!=='won'||run.reprise||!run.newJob)return '';
  return '<div class="reprise-unlocked'+(animate?' opening':'')+'" role="status">'+lockFace+
    '<div><strong>ハード 解放</strong><span>「初めから」で選択できます</span></div></div>';
}
