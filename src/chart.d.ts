declare module "lab-chart" {
  const Chart:
    null | (new (el: HTMLCanvasElement, config: object) => { destroy(): void });
  export default Chart;
}
