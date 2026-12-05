let margin = {top: 10, right: 60, bottom: 30, left: 60},
    width = 750 - margin.left - margin.right,
    height = 750 - margin.top - margin.bottom;




// append the svg object to the body of the page
let svg = d3.select("body")
    .append("svg")
    .style("background-color", "white")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("display", "block")
    .style("margin", "auto");
//clipPath ensures points don't get rendered beyond margins
svg.append("defs").append("clipPath")
    .attr("id", "chart-clip")
    .append("rect")
    .attr("width", width )
    .attr("height", height) ;

let chart = svg.append("g")
    .attr("transform",
        "translate(" + margin.left + "," + margin.top + ")");

//clipPath ensures points don't get rendered beyond margins
let g = chart.append("g")
    .attr("clip-path", "url(#chart-clip)");

let Pairwise = 0
    , Voronoi = 0;

let delaunay = null;



let umap = null,
    diff = null,
    dE = null,
    d0 = null;
Promise.all([d3.dsv('\t', 'xs_mm.palate.12.5.exp.umap.tsv', (d) => {
        return {
            x : +d.x,
            y : +d.y

        };}),
    d3.dsv('\t', 's_mm.palate.12.5.exp.D0.tsv', d3.autoType),
    d3.dsv('\t', 's_mm.palate.12.5.exp.DE.tsv', d3.autoType)])
    .then(([res1, res2, res3],err)=> {
        console.log(err);

        umap = res1;
        d0 = res2;
        dE = res3;

        console.log(umap);
        //console.log(dE);

        diff = d0.map(function (r1, i) {
            const r2 = dE[i]
            let newRow = {}

            Object.keys(r1).forEach((key => {
                newRow[key] = r1[key] - r2[key];
            }))
            return newRow;
        });

        const nD = diff.map((row, i) => ({
            ...umap[i],
            distances: diff[i]
        }));

        //console.log(diff[0]);

        let na = [];

        let xmi = d3.min(umap, (d) => +d.x),
            xma = d3.max(umap, (d) => +d.x),
            ymi = d3.min(umap, (d) => +d.y),
            yma = d3.max(umap, (d) => +d.y);


        // Add X axis
        const x = d3.scaleLinear()
            .domain([xmi, xma])
            .range([0, width]);
        let xaxis = d3.axisBottom(x);
        let xaxisg = chart.append("g")
            .attr("transform", "translate(0," + height + ")")
            .call(xaxis);


        // Add Y axis
        const y = d3.scaleLinear()
            .domain([ymi, yma])
            .range([height, 0]);
        let yaxis = d3.axisLeft(y);
        let yaxisg = chart.append("g")
            .call(yaxis);


        const colorScale = d3.scaleSequential(d3.interpolateRgb('#4f34eb','#eb343a'))


        delaunay = d3.Delaunay.from(umap, d => x(d.x), d => y(d.y));
        let voronoi = delaunay.voronoi([0, 0, width, height]);



        let vg = g.append("g"),
            vlines = vg.selectAll("path")
                .attr("class", "voronoi")

        let pathg = g.append("g"),
            lines = pathg
                .selectAll("line")
                .attr("class", "pairwise");



        let voronoiPolygons = function() {

            let nx = d3.zoomTransform(svg.node()).rescaleX(x);
            let ny= d3.zoomTransform(svg.node()).rescaleY(y);

            delaunay = d3.Delaunay.from(umap, d => nx(d.x), d => ny(d.y));
            voronoi = delaunay.voronoi([0, 0, width, height]);

            vlines = vg.selectAll("path")
                .data(nD)
            vlines.exit().remove();

            if(Voronoi === 0) {
                vlines
                    .attr("stroke", "#FFFFFF")

            } else {
                vlines
                    .data(nD)
                    .join("path")
                    .attr("d", (d, i) => voronoi.renderCell(i))
                    .attr("stroke","grey")
                    .attr("fill", "none")
                    .attr("stroke-width", 2)
            }
        }


        let pairwiseLines = function () {

               if (!currentPoint) {
                   console.log("No active point selected!");
                   return;
               }


               let tIndex = nD.indexOf(currentPoint) + 1;

               let otherPoints = nD.filter(d => d !== currentPoint);
               //console.log("Drawing lines to these points:", otherPoints);
               let currX = d3.zoomTransform(svg.node()).rescaleX(x);
               let currY = d3.zoomTransform(svg.node()).rescaleY(y);

               lines = pathg.selectAll("line")
                   .data(nD)
               lines.exit().remove();


               let lineData = lines.enter()
                   .append("line")
                   //.attr("stroke", colorScale(currentPoint.distances))
                   .attr("stroke", "red")
                   .attr("stroke-width", 2)
                   .style("opacity", 0.25)
                   .on("mouseover", mouseover)
                   .on("mouseleave", mouseleave);

            if(Pairwise === 0) {
                lines.merge(lineData)
                    .attr("x1", currX(currentPoint.x))
                    .attr("y1", currY(currentPoint.y))
                    .attr("x2", d => currX(d.x))
                    .attr("y2", d => currY(d.y))
                    //.attr("stroke", d => colorScale(d.distances[tIndex]))
                    .attr("stroke", "none");
            } else {

                lines.merge(lineData)
                    .attr("x1", currX(currentPoint.x))
                    .attr("y1", currY(currentPoint.y))
                    .attr("x2", d => currX(d.x))
                    .attr("y2", d => currY(d.y))
                    //.attr("stroke", d => colorScale(d.distances[tIndex]))
                    .attr("stroke", (d) => colorScale(currentPoint.distances[nD.indexOf(d)]));

                //Currently experiencing indexing issue with coloring lines
            }
        }


        let tooltip = g.append("div")
            .style("opacity", 0)
            .attr("class", "tooltip")
            .style("background-color", "white")
            .style("border", "solid")
            .style("border-width", "1px")
            .style("border-radius", "5px")
            .style("padding", "10px")

        let currentPoint = null;

        // A function that change the lines when the user hover a point.
        // Its opacity is set to 1: we can now see it.
        let mouseover = function (d) {
            d3.select(this)
                .style("opacity", 1)

        }

        let mouseclick = (event, d) => {

            event.stopPropagation();

            currentPoint = d;

            pairwiseLines();
        }


        let mouseleave = function (d) {
                d3.select(this)
                    .transition()
                    .duration(200)
                    .style("opacity", 0.25)

        }



        // Add data points
        let points = g.append('g')
            .selectAll("circle")
            .data(nD)
            .enter()
            .append("circle")
            .attr("class", "data-point")
            .attr("cx", function (d) {
                return x(d.x);
            })
            .attr("cy", function (d) {
                return y(d.y);
            })
            .attr("r", 7)
            .style("fill", "black")
            .on("click", mouseclick);


        lines = pathg.selectAll("line")
            .on("mouseover", mouseover)
            .on("mouseleave", mouseleave);

        //zoom function
        function zoomed(event) {
            const nx = event.transform.rescaleX(x);
            const ny = event.transform.rescaleY(y);

            xaxisg.call(xaxis.scale(nx));
            yaxisg.call(yaxis.scale(ny));
            points
                .attr("cx", function (d) { return nx(d.x)})
                .attr("cy", function (d) { return ny(d.y)});

            voronoiPolygons()

            pairwiseLines();

        }


        //add zoom to svg
        //NOTE: Translate Extent is apparently very important, the datapoints kept shifting without the margin numbers included
        svg.call(d3.zoom()
            .translateExtent([[0, 0], [width + margin.right + margin.left, height +margin.bottom + margin.top]])
            .scaleExtent([1, 5])
            .on("zoom", zoomed))
            .on("click", () => {
                currentPoint = null;
                pathg.selectAll("line")
                    .transition()
                    .duration(200)
                    .style("opacity", 0)
                    .remove();
            });

        let buttons = d3.select("body")
            .append("container")
            //.attr("width", width + margin.left + margin.right)
            .style("display", "block")
            .style("margin", "auto")
//.style("background-color", "white")

        buttons.append("button")
            .style("display", "block")
            .style("margin", "auto")
            .style("font-size", "14px")
            .on("click", function() { if (Voronoi === 0) { Voronoi =1; voronoiPolygons()} else {Voronoi = 0; voronoiPolygons()}})
            .append("text")
            .text("Voronoi")

        buttons.append("button")
            .style("display", "block")
            .style("margin", "auto")
            .style("font-size", "14px")
            .on("click", function() { if (Pairwise === 0) { Pairwise =1; pairwiseLines();} else {Pairwise = 0; pairwiseLines();}})
            .append("text")
            .text("Pairwise Lines")



    });

