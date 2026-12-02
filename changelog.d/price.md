### Features

- **Price calculator:** with nothing selected, the inspector reckons the price of the job for a quantity. It counts the material of the box around the parts, the laser time at the rate of a machine hour, the setup of the order once, and a markup on all of it, and shows the price per piece and the total. The rates are new settings under "Preise": machine hour, setup per order, material per m², markup. The agent reckons a price with estimate_price, by those rates or others it gives. The time and the cut order of a document are now reckoned once per change, not on every frame.
