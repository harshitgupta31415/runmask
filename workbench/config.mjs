export const config={
  "slug": "runmask",
  "fields": [
    {
      "id": "doc",
      "label": "Mask pairs",
      "value": "[\n  {\"id\":\"door\",\"size\":[2,3],\"reference\":[0,2,4],\"prediction\":[1,2,3]},\n  {\"id\":\"floor\",\"size\":[2,3],\"reference\":[0,4,2],\"prediction\":[0,4,2]},\n  {\"id\":\"empty\",\"size\":[2,3],\"reference\":[6],\"prediction\":[6]}\n]",
      "kind": "text",
      "rows": 9
    },
    {
      "id": "min",
      "label": "Flag IoU below",
      "value": 0.5,
      "kind": "number",
      "min": 0,
      "max": 1,
      "step": 0.01
    }
  ]
}
