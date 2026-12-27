// Model for a BDSM (battle simulation) result.
// Stores the simulated point distribution, win/loss counts, expected value,
// and a score class (plus/close/minus) indicating predicted outcome quality.

//@ts-check
export class BDSMSimu {
    /** Point value -> probability. */
    points: Record<string, number>;
    win: number;
    loss: number;
    scoreClass: 'plus' | 'close' | 'minus' = 'minus';
    expectedValue: number = 0;

    constructor(points: Record<string, number>={}, win= Number.NaN, loss= Number.NaN, scoreClass: BDSMSimu['scoreClass']='minus'){
        this.points = points;
        this.win = win;
        this.loss = loss;
        this.scoreClass = scoreClass;
    }
}
