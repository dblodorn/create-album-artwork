# object-effects Specification

## Purpose

Lets someone apply visual effects to a single layer from the Layers panel's Effects popout: a Gaussian-style blur on every kind of layer, plus brightness, contrast, saturation, a colour tint, noise and a 1-bit old-Mac-style dither on layers that aren't text. Each control resets on its own, and the effects stay with the scene and its export.

## Requirements

### Requirement: Blur any layer
The Effects popout SHALL offer **Blur** with an intensity slider from 0 (off) to 50, measured in artboard units, and showing the current value. It SHALL work on every kind of layer: images, text, drawings and shapes. The blur SHALL be Gaussian-style and centred on the object, and SHALL spread past the object's edges without being clipped. It SHALL look the same at any zoom: the radius is in artboard units, so it scales with the view and with the 3000 px export. Moving the slider SHALL update the canvas live. One drag SHALL be one undo step named "Blur". A **Reset** control SHALL return blur to 0, and SHALL be disabled when blur is already 0. Blur SHALL NOT change the object's position, size, selection handles or hit area.

#### Scenario: Blur text
- **WHEN** a text box is selected and the person opens Effects and drags Blur to 12
- **THEN** the text renders blurred on the canvas as the slider moves, the popout shows 12, and the Edit menu offers "Undo Blur"

#### Scenario: One drag, one undo
- **WHEN** the person drags the Blur slider from 0 through several values to 20 and then undoes once
- **THEN** blur is back to 0

#### Scenario: Works on every layer type
- **WHEN** an image, a drawing and a shape are each given blur 10
- **THEN** each renders blurred

#### Scenario: Reset
- **WHEN** a layer has blur 15 and the person clicks Reset
- **THEN** blur is 0 and Reset is disabled

### Requirement: Blur persists and exports
A layer's blur SHALL be saved with the scene. It SHALL survive a page reload and a JSON export followed by a JSON load, SHALL appear in the PNG export at the same relative strength as on the canvas, and SHALL be undone and redone with the rest of the object's properties. A scene saved without blur SHALL load with blur 0.

#### Scenario: Reload keeps blur
- **WHEN** a shape has blur 10 and the page is reloaded
- **THEN** the shape still renders blurred and the popout shows 10

#### Scenario: Export
- **WHEN** a layer has blur and the person exports a PNG
- **THEN** the export shows the blur, scaled to the 3000 px size

### Requirement: Unsupported browsers degrade clearly
If the browser can't apply filters to canvas drawing, layers SHALL render without blur, brightness, contrast, saturation or tint, and nothing SHALL break. The Effects popout SHALL say that those effects aren't supported in this browser, and their sliders, the tint colour and Tint's Invert switch SHALL be disabled. Noise, Dither, Pixel size, Remove white, Deterioration, Overprint and every Ink starve control SHALL NOT depend on canvas filters: in such a browser they SHALL stay enabled and SHALL render. Effect values already in the scene SHALL be kept, so they show again in a browser that supports them.

#### Scenario: No canvas filter support
- **WHEN** the editor runs in a browser without canvas filter support
- **THEN** the Blur, Brightness, Contrast, Saturation and Tint controls, including Invert, are disabled with a note that they aren't supported here, and layers with those effects render unadjusted without errors

#### Scenario: Noise and dither still work
- **WHEN** the editor runs in a browser without canvas filter support and the person turns Dither on for an image and drags Noise to 30
- **THEN** the image renders as a grainy black-and-white bitmap, and both controls are enabled

#### Scenario: Remove white still works
- **WHEN** the editor runs in a browser without canvas filter support and the person turns Remove white on for a dithered image
- **THEN** the white pixels become transparent, and the switch is enabled

#### Scenario: Overprint still works
- **WHEN** the editor runs in a browser without canvas filter support and the person drags Deterioration to 0.06 on a text box
- **THEN** the letters render worn with hard edges, and the Deterioration and Overprint sliders are enabled

#### Scenario: Values survive
- **WHEN** a scene with blurred, tinted and invert-tinted layers is opened in such a browser, autosaved, and then opened in a browser with support
- **THEN** the layers render blurred and tinted again, with inverted tints still inverted

#### Scenario: Ink starve still works
- **WHEN** the editor runs in a browser without canvas filter support and the person drags Ink starve to 40 on a text box
- **THEN** the letters render starved into patches and spray, and every Ink starve control is enabled

### Requirement: Colour adjustments for non-text layers
For a selected layer that isn't text (an image, a drawing or a shape), the Effects popout SHALL offer, below Blur:
- **Brightness**, **Contrast** and **Saturation**, each a slider from −100 to +100 showing its current value, with 0 meaning unchanged;
- **Tint**, a colour plus a **Strength** slider from 0% to 100% showing its current value, with 0% meaning no tint, and an **Invert** on/off switch on its own row below the colour, off by default.

Their effect on the layer SHALL be:
- Brightness +100 makes the layer twice as bright and −100 makes it black.
- Contrast +100 doubles the contrast and −100 makes the layer flat mid-grey.
- Saturation +100 doubles the saturation and −100 makes the layer greyscale.
- Tint colours the layer's visible pixels towards the chosen colour by Strength, keeping their light and dark (100% is the layer's shading in that colour: white becomes the colour and black stays black). Transparent areas SHALL stay transparent.
- With **Invert** on, Tint SHALL put the colour at the dark end instead: at 100%, black becomes the chosen colour and white stays white, and the tones between run from the colour (darkest) to white (lightest). Strength SHALL mix it in the same way. Invert SHALL apply whether or not Dither is on.

The adjustments SHALL combine with each other and with Blur on the same layer. They SHALL keep the layer's opacity, position, size, selection handles and hit area unchanged, and SHALL look the same at any zoom.

Moving a slider SHALL update the canvas live, and one drag SHALL be one undo step named after the control: "Brightness", "Contrast", "Saturation" or "Tint" (a Strength drag is a "Tint" step). Choosing a tint colour SHALL be one "Tint" step and SHALL apply at once; choosing a colour while Strength is 0% SHALL keep the colour for when Strength is raised. Turning Invert on or off SHALL apply at once and SHALL be one undo step named "Tint invert". Invert SHALL be disabled while Strength is 0% and while freehand drawing is on; its setting SHALL be kept while it is disabled.

For a text layer the popout SHALL show Blur and Overprint only.

#### Scenario: Brighten an image
- **WHEN** an image is selected and the person opens Effects and drags Brightness to 40
- **THEN** the image renders brighter as the slider moves, the popout shows 40, and the Edit menu offers "Undo Brightness"

#### Scenario: Greyscale
- **WHEN** a drawing has Saturation set to −100
- **THEN** it renders in greys only

#### Scenario: Tint a shape
- **WHEN** a shape is selected, the person picks a red tint colour and drags Strength to 100%
- **THEN** the shape renders in shades of red, and the area around it stays transparent

#### Scenario: Invert a dithered drawing
- **WHEN** an image with Dither on renders as a black subject on white, and the person sets a red tint at 100% and turns Invert on
- **THEN** the subject renders red on white, the area around the image stays transparent, and the Edit menu offers "Undo Tint invert"

#### Scenario: Invert without dither
- **WHEN** a greyscale image with Tint 100% in blue has Invert turned on
- **THEN** its darkest areas render blue, its lightest areas white, and the mid-tones light blue

#### Scenario: Invert undo
- **WHEN** the person turns Invert on and then undoes once
- **THEN** Invert is off and the layer renders with the ordinary tint again

#### Scenario: Invert needs strength
- **WHEN** a layer has Tint Strength 0%
- **THEN** the Invert switch is disabled, and raising Strength enables it

#### Scenario: One drag, one undo
- **WHEN** the person drags Contrast from 0 through several values to 30 and then undoes once
- **THEN** contrast is back to 0

#### Scenario: Combined with blur
- **WHEN** an image has Blur 10, Brightness 20 and Tint 50%
- **THEN** it renders blurred, brighter and tinted at the same time

#### Scenario: Text shows Blur only
- **WHEN** a text box is selected and the person opens Effects
- **THEN** the popout shows Blur and Overprint, and none of Brightness, Contrast, Saturation or Tint, nor Invert

### Requirement: Reset each control
Each control in the Effects popout (Blur, Deterioration, Overprint, Brightness, Contrast, Saturation, Tint, Noise, Dither, Pixel size, Ink starve, Softness, Roller, Roller angle, Blob size, Spray, Nicks and Seed) SHALL have its own **Reset**, which SHALL return only that control to its neutral value as one undo step named after the control.

The neutral values SHALL be:
- 0 for Blur, Deterioration, Brightness, Contrast, Saturation, Noise and Ink starve;
- 67 for Overprint;
- 0% Strength with Invert off for Tint;
- off with Remove white off for Dither;
- 2 for Pixel size;
- for the other Ink starve controls, their defaults: Softness 13, Roller 55, Roller angle 14°, Blob size 12, Spray 22, Nicks 25 and Seed 1.

A control's Reset SHALL be disabled while the control is at its neutral value (for Tint, Strength 0% with Invert off; for Dither, Dither off with Remove white off). A Reset SHALL also be disabled in these cases:
- Pixel size's, while Dither is off;
- Overprint's, while Deterioration is 0;
- the Resets of Softness, Roller, Roller angle, Blob size, Spray, Nicks and Seed, while Ink starve is 0.

Resetting SHALL keep related settings as follows:
- Resetting Tint SHALL turn Invert off within the same one "Tint" step and SHALL keep the chosen tint colour.
- Resetting Dither SHALL turn Remove white off within the same one "Dither" step and SHALL keep the chosen Pixel size.
- Resetting Pixel size SHALL leave Remove white as it is.
- Resetting Deterioration SHALL keep the chosen Overprint.
- Resetting Ink starve SHALL keep the other Ink starve controls as they are.

#### Scenario: Reset one control
- **WHEN** an image has Brightness 30 and Saturation −50 and the person clicks Brightness's Reset
- **THEN** Brightness is 0 and its Reset is disabled, and Saturation is still −50

#### Scenario: Reset is undoable
- **WHEN** the person resets Tint from 60% and then undoes
- **THEN** Tint Strength is 60% again, with the same colour

#### Scenario: Reset Tint turns Invert off
- **WHEN** a layer has Tint 80% in red with Invert on, and the person clicks Tint's Reset and then undoes once
- **THEN** after the Reset Tint is 0% with Invert off and the colour still red; after the undo it is 80% with Invert on again

#### Scenario: Reset Dither keeps Pixel size
- **WHEN** a layer has Dither on with Pixel size 5 and the person clicks Dither's Reset
- **THEN** Dither is off, and turning it on again uses Pixel size 5

#### Scenario: Reset Dither turns Remove white off
- **WHEN** a layer has Dither on with Remove white on, and the person clicks Dither's Reset and then undoes once
- **THEN** after the Reset Dither and Remove white are both off; after the undo both are on again

#### Scenario: Remove white alone keeps Dither's Reset enabled
- **WHEN** a layer has Dither off but Remove white still on from earlier
- **THEN** Dither's Reset is enabled, and clicking it turns Remove white off

#### Scenario: Reset Deterioration keeps Overprint
- **WHEN** a text box has Deterioration 0.06 and Overprint 80, and the person clicks Deterioration's Reset
- **THEN** Deterioration is 0, the text renders plain, Overprint's slider and Reset are disabled, and raising Deterioration again uses Overprint 80

#### Scenario: Reset Overprint
- **WHEN** a text box has Deterioration 0.06 and Overprint 85, and the person clicks Overprint's Reset
- **THEN** Overprint is 67 and its Reset is disabled, and the Edit menu offers "Undo Overprint"

#### Scenario: Neutral controls
- **WHEN** a layer with no effects is selected and the person opens Effects
- **THEN** every Reset in the popout is disabled

#### Scenario: Reset Ink starve keeps its settings
- **WHEN** a text box has Ink starve 40, Roller 80 and Seed 9, and the person clicks Ink starve's Reset
- **THEN** the text renders plain, the other Ink starve controls and their Resets are disabled, and raising Ink starve again uses Roller 80 and Seed 9

#### Scenario: Reset an Ink starve control
- **WHEN** an image has Ink starve 40 and Spray 70, and the person clicks Spray's Reset
- **THEN** Spray is 22 and its Reset is disabled, Ink starve is still 40, and the Edit menu offers "Undo Spray"

### Requirement: Colour adjustments persist and export
A layer's brightness, contrast, saturation, tint colour, tint strength and tint Invert SHALL be saved with the scene. They SHALL survive a page reload and a JSON export followed by a JSON load, SHALL appear in the PNG export as they look on the canvas, and SHALL be undone and redone with the rest of the object's properties. Copies made by paste SHALL keep the adjustments. A scene saved without them SHALL load with every adjustment at its neutral value.

#### Scenario: Reload keeps adjustments
- **WHEN** an image has Contrast 25 and Tint 40% in blue with Invert on, and the page is reloaded
- **THEN** the image still renders with them, and the popout shows Contrast 25 and Tint 40% in blue with Invert on

#### Scenario: Export
- **WHEN** a layer has colour adjustments and the person exports a PNG
- **THEN** the export shows the layer adjusted as on the canvas

#### Scenario: Pasted copy keeps Invert
- **WHEN** a layer with an inverted tint is copied and pasted
- **THEN** the copy renders with the same inverted tint and its popout shows Invert on

#### Scenario: Older scene
- **WHEN** the person loads a JSON scene saved before this change
- **THEN** every layer renders as before, and its adjustments read as neutral, with Invert off

### Requirement: Noise for non-text layers
For a selected layer that isn't text (an image, a drawing or a shape), the Effects popout SHALL offer **Noise**, a slider from 0 (off) to 100 showing its current value. Noise SHALL add monochrome grain to the layer's visible pixels, stronger as the value rises. Transparent areas SHALL stay transparent, and the layer's opacity, position, size, selection handles and hit area SHALL be unchanged.

The grain SHALL be stable: it SHALL NOT change when the canvas redraws, when the layer is selected or moved, or when the scene is reloaded. Its grain size SHALL be in artboard units, so it looks the same at any zoom and in the 3000 px export. Noise SHALL work with or without Dither.

Moving the slider SHALL update the canvas live, and one drag SHALL be one undo step named "Noise". For a text layer the popout SHALL NOT show Noise.

#### Scenario: Add grain to an image
- **WHEN** an image is selected and the person opens Effects and drags Noise to 40
- **THEN** the image renders grainy as the slider moves, the popout shows 40, and the Edit menu offers "Undo Noise"

#### Scenario: Grain doesn't shimmer
- **WHEN** a shape has Noise 50 and the person moves it, deselects it and reloads the page
- **THEN** the grain pattern on the shape is the same throughout

#### Scenario: Same at any zoom
- **WHEN** a layer has Noise 30 and the person zooms from 50% to 200%
- **THEN** the grain scales with the layer instead of staying a fixed screen size

#### Scenario: One drag, one undo
- **WHEN** the person drags Noise from 0 through several values to 60 and then undoes once
- **THEN** Noise is back to 0

### Requirement: Dither for non-text layers
For a selected layer that isn't text, the Effects popout SHALL offer **Dither**, an on/off switch, and a **Pixel size** slider from 1 to 8 artboard units showing its current value, 2 by default. Below Pixel size, on its own row, it SHALL offer **Remove white**, an on/off switch, off by default. Pixel size and Remove white SHALL be disabled while Dither is off, and Remove white SHALL keep its setting while it is disabled.

With Dither on, the layer SHALL render as a 1-bit bitmap in the style of early Macintosh paint programs: every visible pixel black or white, with error-diffusion dithering standing in for the greys. Each bitmap pixel SHALL be a square Pixel size artboard units wide. The pixels SHALL be aligned to the layer, so moving or rotating it keeps the pattern, and scaling it keeps the pixel size on the artboard. Transparent areas SHALL stay transparent, and the layer's opacity, position, size, selection handles and hit area SHALL be unchanged. It SHALL look the same at any zoom and in the 3000 px export.

With Dither and Remove white both on, the white bitmap pixels SHALL become transparent, leaving only the black ones, so the layers and background behind show through. The dithering itself SHALL be unchanged: the same pixels SHALL be black as with Remove white off. Remove white SHALL have no effect while Dither is off.

Dither SHALL combine with the other effects in this order:
- Brightness, Contrast and Saturation apply first, so they set how much of the layer turns black or white (raising Brightness turns more pixels white, which Remove white then clears).
- Noise applies before dithering, so it roughens the bitmap.
- Remove white applies to the bitmap, before Tint.
- Tint applies after dithering, colouring the white pixels and keeping the black ones black; with Invert on it colours the black pixels instead. With Remove white on there are no white pixels, so only an inverted tint changes the layer's colour.
- Blur applies last, softening the bitmap.

Turning Dither on or off SHALL be one undo step named "Dither". One Pixel size drag SHALL be one undo step named "Pixel size". Turning Remove white on or off SHALL apply at once and SHALL be one undo step named "Remove white". For a text layer the popout SHALL NOT show Dither, Pixel size or Remove white.

#### Scenario: Bitmap an image
- **WHEN** an image is selected and the person opens Effects and turns Dither on
- **THEN** the image renders in black and white pixels only, with dithered greys, and the Edit menu offers "Undo Dither"

#### Scenario: Chunkier pixels
- **WHEN** a dithered image has Pixel size raised from 2 to 6
- **THEN** its bitmap pixels become three times as wide, and the popout shows 6

#### Scenario: Pixel size needs Dither
- **WHEN** a layer with Dither off is selected and the person opens Effects
- **THEN** the Pixel size slider is disabled

#### Scenario: Remove the white
- **WHEN** a dithered image renders as a black subject on white over a red artboard background, and the person turns Remove white on
- **THEN** the white pixels become transparent, so the subject's black pixels show over red, and the Edit menu offers "Undo Remove white"

#### Scenario: Remove white undo
- **WHEN** the person turns Remove white on and then undoes once
- **THEN** Remove white is off and the white pixels are opaque again

#### Scenario: Remove white needs Dither
- **WHEN** a layer with Dither off is selected and the person opens Effects
- **THEN** the Remove white switch is disabled; turning Dither on enables it

#### Scenario: Kept while Dither is off
- **WHEN** a dithered layer has Remove white on, and the person turns Dither off and on again
- **THEN** Remove white is still on and the white pixels are transparent again

#### Scenario: Coloured dots
- **WHEN** a dithered image has Remove white on and Tint 100% in red with Invert on
- **THEN** its remaining pixels render red, with transparency where the white was

#### Scenario: Brightness as threshold
- **WHEN** a dithered image has Brightness raised from 0 to 50
- **THEN** more of its pixels render white

#### Scenario: Tinted paper
- **WHEN** a dithered shape has Tint 100% in blue
- **THEN** its pixels render blue and black only

#### Scenario: Move keeps the pattern
- **WHEN** a dithered image is moved across the artboard
- **THEN** its bitmap pattern moves with it unchanged

#### Scenario: Text shows neither
- **WHEN** a text box is selected and the person opens Effects
- **THEN** the popout shows neither Noise nor Dither nor Pixel size nor Remove white

### Requirement: Noise and dither persist and export
A layer's Noise, Dither, Pixel size and Remove white SHALL be saved with the scene. They SHALL survive a page reload and a JSON export followed by a JSON load, SHALL appear in the PNG export as they look on the canvas, and SHALL be undone and redone with the rest of the object's properties. Copies made by paste SHALL keep them. A scene saved without them SHALL load with Noise 0, Dither off, Pixel size 2 and Remove white off.

#### Scenario: Reload keeps them
- **WHEN** an image has Noise 20, Dither on, Pixel size 4 and Remove white on, and the page is reloaded
- **THEN** the image still renders grainy and dithered at that pixel size with its white removed, and the popout shows the same values

#### Scenario: Export
- **WHEN** a dithered layer is exported as a PNG
- **THEN** the export shows the same bitmap, with pixels scaled to the 3000 px size

#### Scenario: Export with Remove white
- **WHEN** a dithered layer with Remove white on sits over a coloured background and is exported as a PNG
- **THEN** the background colour shows through where the white pixels were, as on the canvas

#### Scenario: Paste keeps them
- **WHEN** a dithered layer with noise and Remove white on is copied and pasted
- **THEN** the copy has the same Noise, Dither, Pixel size and Remove white

#### Scenario: Older scene
- **WHEN** the person loads a JSON scene saved before this change
- **THEN** every layer renders as before, with Noise 0, Dither off and Remove white off

### Requirement: Overprint for text layers
For a selected text layer, the Effects popout SHALL offer **Overprint**, below Blur, with two sliders, each showing its current value:
- **Deterioration**, from 0 (off) to 0.15, measured as a fraction of the text's font size;
- **Overprint**, from 2 to 98, 67 by default.

With Deterioration above 0, the text SHALL render as if the letters were blurred by Deterioration × font size and then cut back to a hard edge. Pixels below the Overprint threshold SHALL become fully transparent and those above it fully opaque, so no blur remains visible. Raising Overprint SHALL make the letters bolder, and lowering it SHALL make them thinner. Raising Deterioration SHALL round corners and fill in or wear away more of each letter. Overprint SHALL apply to every letter and line in the text box, together.

The effect SHALL keep:
- the text's own colours, including different colours on different characters;
- the layer's opacity;
- the layer's position, size, selection handles and hit area.

Letters made bolder SHALL NOT be clipped at the text box's edges. A text shadow SHALL follow the overprinted letter shapes. The result SHALL be the same on every redraw, with nothing random. It SHALL scale with the text: scaling the layer or changing its font size keeps the same look relative to the letters. It SHALL look the same at any zoom and in the 3000 px export, and moving or rotating the layer SHALL keep it unchanged. The text SHALL stay editable with the effect on, and the effect SHALL stay applied while it is edited.

Moving a slider SHALL update the canvas live. One drag SHALL be one undo step, named "Deterioration" or "Overprint". The Overprint slider SHALL be disabled while Deterioration is 0, and SHALL keep its value while disabled. Overprint SHALL combine with Blur: Blur applies after Overprint, softening its hard edges.

For a layer that isn't text, the popout SHALL NOT show Overprint.

#### Scenario: Wear the text
- **WHEN** a text box is selected and the person opens Effects and drags Deterioration to 0.06
- **THEN** the letters render with rounded, ink-spread edges as the slider moves, the popout shows 0.06, and the Edit menu offers "Undo Deterioration"

#### Scenario: Bolder and thinner
- **WHEN** a text box has Deterioration 0.06 and the person raises Overprint from 67 to 85, then lowers it to 40
- **THEN** the letters grow bolder at 85, and at 40 they are thinner than at 67

#### Scenario: Hard edges, same colour
- **WHEN** red text has Deterioration 0.08
- **THEN** the letters render solid red with hard edges, no blurred halo, and transparent space around them

#### Scenario: Overprint needs Deterioration
- **WHEN** a text box with Deterioration 0 is selected and the person opens Effects
- **THEN** the Overprint slider is disabled, and raising Deterioration enables it

#### Scenario: One drag, one undo
- **WHEN** the person drags Overprint from 67 through several values to 80 and then undoes once
- **THEN** Overprint is back to 67

#### Scenario: Scales with the text
- **WHEN** a text box with Deterioration 0.06 is scaled to twice its size
- **THEN** the letters keep the same worn shapes, twice as large

#### Scenario: Same at any zoom
- **WHEN** a text box has Deterioration 0.06 and the person zooms from 50% to 200%
- **THEN** the letter shapes look the same, only larger

#### Scenario: Edit worn text
- **WHEN** a text box with Deterioration 0.06 is double-clicked and the person types more letters
- **THEN** the new letters render worn like the others, and the text cursor stays visible

#### Scenario: Combined with blur
- **WHEN** a text box has Deterioration 0.06 and Blur 4
- **THEN** it renders with the worn letter shapes, softened by the blur

#### Scenario: Not offered on images
- **WHEN** an image is selected and the person opens Effects
- **THEN** the popout shows no Overprint section

### Requirement: Overprint persists and exports
A text layer's Deterioration and Overprint SHALL be saved with the scene. They SHALL survive a page reload and a JSON export followed by a JSON load, SHALL appear in the PNG export as they look on the canvas, and SHALL be undone and redone with the rest of the object's properties. Copies made by paste SHALL keep them. A scene saved without them SHALL load with Deterioration 0 and Overprint 67.

#### Scenario: Reload keeps them
- **WHEN** a text box has Deterioration 0.05 and Overprint 75, and the page is reloaded
- **THEN** the text still renders worn, and the popout shows Deterioration 0.05 and Overprint 75

#### Scenario: Export
- **WHEN** a text box with Overprint is exported as a PNG
- **THEN** the export shows the same worn letters, scaled to the 3000 px size

#### Scenario: Paste keeps them
- **WHEN** a worn text box is copied and pasted
- **THEN** the copy has the same Deterioration and Overprint

#### Scenario: Older scene
- **WHEN** the person loads a JSON scene saved before this change
- **THEN** every text layer renders as before, with Deterioration 0 and Overprint 67

### Requirement: Effects grouped into sections
The Effects popout SHALL group its controls into sections, each framed by a hairline border with square corners.

For an image the sections SHALL be, in this order:
1. **Blur**
2. **Brightness**, **Contrast** and **Saturation**
3. **Tint**: Strength, colour and Invert
4. **Noise**
5. **Dither**: the Dither switch, Pixel size and Remove white
6. **Ink starve**: Ink starve, Softness, Roller, Roller angle, Blob size, Spray, Nicks and Seed

For a shape or a drawing the sections SHALL be the first five of these, in the same order, without Ink starve.

For a text layer the popout SHALL show only these sections, in this order:
1. **Blur**
2. **Overprint**: Deterioration and Overprint
3. **Ink starve**: the same controls as for an image

Each control's Reset SHALL stay with its control, inside its section. The note that some effects aren't supported in this browser SHALL still appear when it applies. The border colour SHALL come from the theme, so the sections read in both light and dark mode.

#### Scenario: Five sections for an image
- **WHEN** a rectangle is selected and the person opens Effects
- **THEN** the popout shows five framed sections, in order: Blur; Brightness, Contrast and Saturation; Tint with its colour and Invert; Noise; Dither with Pixel size and Remove white

#### Scenario: One section for text
- **WHEN** a text box is selected and the person opens Effects
- **THEN** the popout shows three framed sections, in order: Blur; Overprint with Deterioration and Overprint; Ink starve with its eight controls

#### Scenario: Both colour modes
- **WHEN** the colour mode is switched between Light and Dark with the Effects popout open
- **THEN** the section borders stay visible in both

#### Scenario: Six sections for an image
- **WHEN** an image is selected and the person opens Effects
- **THEN** the popout shows six framed sections, in order: Blur; Brightness, Contrast and Saturation; Tint with its colour and Invert; Noise; Dither with Pixel size and Remove white; Ink starve with its eight controls

### Requirement: Ink starve for text and image layers
For a selected text layer or image layer, the Effects popout SHALL offer **Ink starve**. It SHALL appear in its own section (see "Effects grouped into sections"), with these sliders, each showing its current value:
- **Ink starve**, from 0 (off) to 100: how dry the roller is;
- **Softness**, from 0 to 50, 13 by default: how gradually solid ink turns to spray;
- **Roller**, from 0 to 100, 55 by default: how strongly the ink falls off along the roller;
- **Roller angle**, from 0° to 359°, 14° by default: the direction in which the ink runs dry;
- **Blob size**, from 2 to 50, 12 by default: the size of the patches of more and less ink, as a percentage of the layer's longer side;
- **Spray**, from 0 to 100, 22 by default: how much overspray lands just past the edges;
- **Nicks**, from 0 to 100, 25 by default: how often small voids are cut out of the solid ink;
- **Seed**, from 1 to 100, 1 by default: which pattern is drawn. Each value gives a different pattern with the same character.

With Ink starve above 0, the layer SHALL render as if printed by a roller running out of ink:
- it stays solid where the ink held, and breaks into soft patches and fine spray where it ran out;
- small nicks appear in the solid ink;
- a scatter of spray falls just outside the edges where the ink is fading.

Raising Ink starve SHALL leave less ink. Raising Roller SHALL make the side the roller angle points towards drier than the opposite side. Raising Softness SHALL widen the band between solid and spray. Raising Spray SHALL scatter more overspray past the edges, and Spray 0 SHALL leave none. Nicks 0 SHALL cut no nicks.

Where the ink is starved, the layer SHALL become transparent, showing whatever is behind it. Ink that remains SHALL keep the layer's own colours:
- the text's colours, including different colours on different characters;
- an image's pixels.

Spray SHALL take the colour of the layer near it. The effect SHALL keep:
- the layer's opacity;
- the layer's position, size, selection handles and hit area.

A text shadow SHALL follow the starved letters.

The pattern SHALL be the same on every redraw for the same settings, with nothing random from one redraw to the next. It SHALL belong to the layer:
- moving or rotating the layer SHALL leave it unchanged;
- scaling the layer SHALL scale it with the layer;
- it SHALL look the same at any zoom and in the 3000 px export, apart from resolution.

Two layers with the same settings but different Seeds SHALL starve differently. Text SHALL stay editable with the effect on, and new letters SHALL render starved like the others.

Moving a slider SHALL update the canvas live, and one drag SHALL be one undo step named after the slider. Every slider but Ink starve SHALL be disabled while Ink starve is 0, and SHALL keep its value while disabled.

Ink starve SHALL combine with the other effects:
- On text, it SHALL apply after Overprint, so worn letters are then starved.
- On an image, it SHALL apply after the colour adjustments, Noise, Dither and Tint.
- On either, Blur SHALL apply after Ink starve, softening it.

For a shape or a drawing, the popout SHALL NOT show Ink starve.

#### Scenario: Starve the text
- **WHEN** a text box is selected and the person opens Effects and drags Ink starve to 40
- **THEN** the letters break into patches and spray as the slider moves, the popout shows 40, and the Edit menu offers "Undo Ink starve"

#### Scenario: More starve, less ink
- **WHEN** a text box has Ink starve 30 and the person raises it to 70
- **THEN** less of the letters is inked at 70 than at 30

#### Scenario: The roller runs dry on one side
- **WHEN** a wide text box has Ink starve 40, Roller 80 and Roller angle 0°
- **THEN** the right-hand side of the text has less ink than the left-hand side

#### Scenario: Starve an image
- **WHEN** an opaque photo is selected and the person drags Ink starve to 50
- **THEN** parts of the photo become transparent in patches and speckle, and the remaining pixels keep the photo's colours

#### Scenario: Controls need Ink starve
- **WHEN** a layer with Ink starve 0 is selected and the person opens Effects
- **THEN** Softness, Roller, Roller angle, Blob size, Spray, Nicks and Seed are disabled, and raising Ink starve enables them

#### Scenario: Seed changes the pattern
- **WHEN** a text box has Ink starve 40 and the person changes Seed from 1 to 2
- **THEN** the text starves in a different pattern with the same overall amount of ink, and the Edit menu offers "Undo Seed"

#### Scenario: No spray
- **WHEN** a text box has Ink starve 40 and Spray 0
- **THEN** no ink lands outside the letters

#### Scenario: Same pattern after moving and zooming
- **WHEN** a starved text box is moved, rotated, and the view is zoomed from 50% to 200%
- **THEN** the starved pattern on the letters is the same throughout, only moved, turned and larger

#### Scenario: Scales with the layer
- **WHEN** a starved image is scaled to twice its size
- **THEN** it keeps the same pattern, twice as large

#### Scenario: Combined with Overprint
- **WHEN** a text box has Deterioration 0.06 and Ink starve 40
- **THEN** the letters render with worn, rounded shapes that are then starved into patches and spray

#### Scenario: Not offered on shapes
- **WHEN** a rectangle is selected and the person opens Effects
- **THEN** the popout shows no Ink starve section

### Requirement: Ink starve persists and exports
A layer's Ink starve settings (Ink starve, Softness, Roller, Roller angle, Blob size, Spray, Nicks and Seed) SHALL be saved with the scene. They SHALL:
- survive a page reload, and a JSON export followed by a JSON load;
- appear in the PNG export as they look on the canvas;
- be undone and redone with the rest of the object's properties.

Copies made by paste SHALL keep them. Merge and Rasterize SHALL bake the starved look into the new image, spray included, without clipping it. A scene saved without them SHALL load with Ink starve off and every other Ink starve control at its default.

#### Scenario: Reload keeps them
- **WHEN** a text box has Ink starve 45, Roller angle 90° and Seed 7, and the page is reloaded
- **THEN** it renders with the same starved pattern, and the popout shows Ink starve 45, Roller angle 90° and Seed 7

#### Scenario: Export
- **WHEN** a starved image is exported as a PNG
- **THEN** the export shows the same starved pattern, scaled to the 3000 px size

#### Scenario: Paste keeps them
- **WHEN** a starved text box is copied and pasted
- **THEN** the copy has the same Ink starve settings and starves in the same pattern

#### Scenario: Rasterize keeps the spray
- **WHEN** a starved text box with Spray 60 is rasterized
- **THEN** the new image shows the same starved letters, with the spray past their edges intact

#### Scenario: Older scene
- **WHEN** the person loads a JSON scene saved before this change
- **THEN** every layer renders as before, with Ink starve 0
