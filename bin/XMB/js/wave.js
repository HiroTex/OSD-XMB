//////////////////////////////////////////////////////////////////////////
///*				   			  WAVE							  *///
/// 				   		  										   ///
///					The Background Wave visual effect.				   ///
/// 				   		  										   ///
//////////////////////////////////////////////////////////////////////////

const Waves = (() => {
    // Wave constants
    let screenHeight = ScrCanvas.height;
    let screenWidth  = ScrCanvas.width;
    let time         = 0;
    let frame        = 0;
    const step       = 6;
    const data       = {};
    data.Y1          = [];
    data.Y2          = [];
    data.Y1T         = 0;
    data.Y2T         = 0;

    // Wave constants
    const wave1ColorBottom = Color.new(0, 0, 0, 36);
    const wave1Amplitude   = 30;
    const wave1Speed       = 0.038f;
    const wave2Amplitude   = 32;
    const waveLength       = 0.005f;
    const wave2Speed       = 0.042f;
    const glowHeight       = 4;

    // Precompute x-wave values
    const precomputedXWave = [];

    function precomputeValues() {
        for (let x = 0; x <= screenWidth; x += step) {
            precomputedXWave[x] = x * waveLength;
        }
    }

    precomputeValues();

    let wave2ColorTop, wave2ColorBottom, wave2ColorGlow;

    function SetColor(themeColor) {
        const r = Math.min(themeColor.R + 65, 255);
        const g = Math.min(themeColor.G + 65, 255);
        const b = Math.min(themeColor.B + 90, 255);

        wave2ColorTop = Color.new(r, g, b, 127);
        wave2ColorBottom = Color.new(r, g, b, 96);
        wave2ColorGlow = Color.new(r, g, b, 0);
    }

    function ComputeYs(baseYStart) {
        data.Y1 = [];
        data.Y2 = [];
        const timeWave1 = time * wave1Speed;
        const timeWave2 = time * wave2Speed;

        for (let x = 0; x <= screenWidth; x += step) {
            const waveX = precomputedXWave[x];
            data.Y1[x] = ~~(baseYStart + Math.sinf(waveX + timeWave1) * wave1Amplitude);
            data.Y2[x] = ~~(baseYStart + Math.sinf(waveX + timeWave2) * wave2Amplitude);
        }

        data.Y1T = ~~(baseYStart + Math.sinf(screenWidth * waveLength + timeWave1) * wave1Amplitude);
        data.Y2T = ~~(baseYStart + Math.sinf(screenWidth * waveLength + timeWave2) * wave2Amplitude);
    }

    // The wave silhouette is drawn as a chain of quads sharing their top
    // edge, so the GS rasterizes one continuous diagonal per segment
    // instead of a 6px staircase of axis-aligned rect edges.
    function DrawStrips() {
        const H = screenHeight;
        for (let x = 0; x < screenWidth; x += step) {
            let nx = x + step;
            if (nx > screenWidth) { nx = screenWidth; }

            const last = (nx === screenWidth);
            const y1a = data.Y1[x];
            const y2a = data.Y2[x];
            const y1b = last ? data.Y1T : data.Y1[nx];
            const y2b = last ? data.Y2T : data.Y2[nx];

            Draw.quad(x, y1a, nx, y1b, x, H, nx, H, wave1ColorBottom);

            Draw.quad(x, y2a - glowHeight, nx, y2b - glowHeight, x, y2a, nx, y2b,
                wave2ColorGlow, wave2ColorGlow, wave2ColorTop, wave2ColorTop);

            Draw.quad(x, y2a, nx, y2b, x, H, nx, H,
                wave2ColorTop, wave2ColorTop, wave2ColorBottom, wave2ColorBottom);
        }
    }

    function Render() {
        const baseYStart = (screenHeight >> 1) + 96;

        if (ScrCanvas.width !== screenWidth) {
            screenWidth = ScrCanvas.width;
            precomputeValues();
        }

        if (frame % 2 !== 0) {
            DrawStrips();
        }
        else {
            ComputeYs(baseYStart);
            DrawStrips();
            time++; if (time === 6284) time = 0;
        }

        frame++; if (frame === 2) frame = 0;
    }

    return {
        Render, SetColor,
    };
})();

// Set the Waves' color.
Waves.SetColor(getBgColor());
console.log("INIT LIB: WAVES COMPLETE");
